import { due, reminders } from '../../shared/reminders'
import { dayIn, endOf, isDateOnly } from '../../shared/time'
import type { Edition, EventsFile, Race, UserState, When, WhenField } from '../../shared/types'
import { parseEvents } from '../../src/lib/data'
import type { Fetch, PushNote, PushSubscription } from './push'
import { emptyRuntime, readRuntime, readUser, type KV, type Runtime } from './store'

const HOUR = 3_600_000
const KEEP_SENT_MS = 400 * 24 * HOUR
const STALE_MS = 48 * HOUR

type Field = WhenField | 'raceDay'
const LABEL: Record<Field, string> = {
  opens: 'Anmeldestart', closes: 'Anmeldefrist', draw: 'Auslosung', paymentDue: 'Zahlungsfrist', raceDay: 'Lauftag',
}
// Welche Terminänderungen je Bewerbungsstatus noch interessieren
const RELEVANT: Record<string, Field[]> = {
  none: ['opens', 'closes', 'draw', 'raceDay'],
  applied: ['draw', 'paymentDue', 'raceDay'],
  accepted: ['paymentDue', 'raceDay'],
  rejected: [],
}

/** Liefert true, wenn der Push-Dienst die Mitteilung angenommen hat. */
export type Deliver = (note: PushNote, ttlSeconds: number) => Promise<boolean>

export async function loadFile(url: string, fetch: Fetch): Promise<EventsFile | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(25_000) })
    return res.ok ? parseEvents(await res.json()) : null
  } catch {
    return null
  }
}

function describe(when: When): string {
  const day = dayIn(when, 'Europe/Berlin').split('-').reverse().join('.')
  if (isDateOnly(when)) return `${day} (Uhrzeit unbekannt)`
  const time = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' })
    .format(new Date(when))
  return `${day}, ${time} Uhr (deutsche Zeit)`
}

/**
 * Neue und geänderte Termine der Favoriten. Verglichen wird nur mit bereits gesehenen Werten: der erste Lauf
 * und ein neuer Favorit merken sich den Stand still. Gescheiterte Meldungen bleiben ungesehen.
 */
async function changes(file: EventsFile, user: UserState, seen: Runtime['seen'], now: Date, deliver: Deliver) {
  const next: Runtime['seen']['races'] = {}
  for (const id of user.favorites) {
    const race = file.races.find((r) => r.id === id)
    if (!race) {
      if (seen.races[id]) next[id] = seen.races[id]
      continue
    }
    const known = Object.hasOwn(seen.races, id) ? seen.races[id] : null
    next[id] = { ...known }
    for (const edition of file.editions.filter((e) => e.raceId === id)) {
      await editionChanges(edition, race, user, known, next[id], now, deliver)
    }
  }
  seen.races = next
}

async function editionChanges(
  e: Edition, race: Race, user: UserState, known: Record<string, string> | null,
  values: Record<string, string>, now: Date, deliver: Deliver,
) {
  for (const field of Object.keys(LABEL) as Field[]) {
    const fact = e[field]
    if (!fact || fact.level === 'estimated') continue
    const key = `${e.id}|${field}`
    const value = fact.value
    const old = known?.[key]
    if (old === value) continue
    const report = known !== null && RELEVANT[user.status[e.id] ?? 'none'].includes(field) &&
      endOf(value, race.tz) > now
    if (report) {
      const ok = await deliver({
        title: `${race.name}: ${old === undefined ? 'Neuer Termin' : 'Termin geändert'}`,
        body: `${LABEL[field]}: ${describe(value)}.`,
        tag: `${key}|change|${value}`,
        raceId: race.id,
      }, 24 * 3600)
      if (!ok) continue
    }
    values[key] = value
  }
}

export interface CronContext {
  kv: KV
  eventsUrl: string
  fetch: Fetch
  now: Date
  send: (subscription: PushSubscription, note: PushNote, ttl: number) => Promise<number>
}

/** Ein Durchlauf: fällige Reminder, Terminänderungen, Wächter. Schreibt 'runtime' nur bei Änderung. */
export async function cron({ kv, eventsUrl, fetch, now, send }: CronContext): Promise<void> {
  const stored = await readUser(kv)
  if (!stored) return
  const { subscription, user } = stored
  const { raw, runtime } = await readRuntime(kv)
  const file = await loadFile(eventsUrl, fetch)

  let gone = false
  const deliver: Deliver = async (note, ttl) => {
    if (gone) return false
    try {
      const status = await send(subscription, note, ttl)
      gone = status === 404 || status === 410
      return status >= 200 && status < 300
    } catch {
      return false
    }
  }

  const t = now.getTime()
  runtime.sent = Object.fromEntries(
    Object.entries(runtime.sent).filter(([, at]) => t - Date.parse(at) <= KEEP_SENT_MS))

  if (file) {
    runtime.seen.generatedAt = file.generatedAt
    for (const r of due(reminders(file, user), runtime.sent, now)) {
      const ok = await deliver({ title: r.title, body: r.body, tag: r.key, raceId: r.raceId },
        (Date.parse(r.until) - t) / 1000)
      if (ok) runtime.sent[r.key] = now.toISOString()
    }
    await changes(file, user, runtime.seen, now, deliver)
  }

  // Wächter: auch ohne erreichbare Datei zählt der zuletzt gesehene Stand.
  const age = t - Date.parse(runtime.seen.generatedAt ?? '')
  const warned = Date.parse(runtime.lastStaleWarning ?? '')
  if (age > STALE_MS && !(t - warned < 24 * HOUR)) {
    const ok = await deliver({
      title: 'Laufevents: Daten veraltet',
      body: 'Die Termine wurden seit über 48 Stunden nicht aktualisiert. Prüfe wichtige Fristen beim Veranstalter.',
      tag: 'stale',
    }, 24 * 3600)
    if (ok) runtime.lastStaleWarning = now.toISOString()
  }

  if (gone) {
    // Nur löschen, wenn inzwischen nicht neu gekoppelt wurde.
    const current = await readUser(kv)
    if (current?.subscription.endpoint === subscription.endpoint) await kv.delete('user')
  }
  const next = JSON.stringify(runtime)
  if (next !== (raw ?? JSON.stringify(emptyRuntime()))) await kv.put('runtime', next)
}
