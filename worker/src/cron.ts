import { due, reminders } from '../../shared/reminders'
import { dayIn, endOf, germanTime, instant, isDateOnly } from '../../shared/time'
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
  return `${day}, ${germanTime(when)} Uhr (deutsche Zeit)`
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

/** Meldet die Änderungen einer Ausgabe gebündelt; erst eine angenommene Meldung gilt als gesehen. */
async function editionChanges(
  e: Edition, race: Race, user: UserState, known: Record<string, string> | null,
  values: Record<string, string>, now: Date, deliver: Deliver,
) {
  const changed: { key: string; field: Field; when: When; isNew: boolean }[] = []
  for (const field of Object.keys(LABEL) as Field[]) {
    const fact = e[field]
    if (!fact || fact.level === 'estimated') continue
    const key = `${e.id}|${field}`
    const old = known?.[key]
    if (old !== undefined && instant(old) === instant(fact.value)) continue
    const report = known !== null && RELEVANT[user.status[e.id] ?? 'none'].includes(field) &&
      endOf(fact.value, race.tz) > now
    if (report) changed.push({ key, field, when: fact.value, isNew: old === undefined })
    else values[key] = instant(fact.value)
  }
  if (!changed.length) return
  const one = changed.length === 1
  const title = changed.every((c) => c.isNew)
    ? (one ? 'Neuer Termin' : 'Neue Termine')
    : (one ? 'Termin geändert' : 'Termine geändert')
  const ok = await deliver({
    title: `${race.name}: ${title}`,
    body: changed.map((c) => `${LABEL[c.field]}: ${describe(c.when)}.`).join('\n'),
    tag: `${e.id}|change|${changed.map((c) => `${c.field}=${instant(c.when)}`).join()}`,
    raceId: race.id,
  }, 24 * 3600)
  if (ok) for (const c of changed) values[c.key] = instant(c.when)
}

export interface CronContext {
  kv: KV
  eventsUrl: string
  fetch: Fetch
  now: Date
  send: (subscription: PushSubscription, note: PushNote, ttl: number) => Promise<number>
}

/** Ohne Kopplung bleibt nichts liegen. */
async function dropRuntime(kv: KV) {
  if (await kv.get('runtime') !== null) await kv.delete('runtime')
}

/**
 * Ein Durchlauf: fällige Reminder, Terminänderungen, Wächter. Schreibt 'runtime' nur bei Änderung und nach
 * jedem Block mit Versand; 'user' wird hier nie geschrieben (eine erloschene Adresse steht in goneEndpoint).
 */
export async function cron({ kv, eventsUrl, fetch, now, send }: CronContext): Promise<void> {
  const stored = await readUser(kv)
  if (!stored) return dropRuntime(kv)
  const { subscription, user } = stored
  const { raw, runtime } = await readRuntime(kv)
  if (runtime.goneEndpoint === subscription.endpoint) return
  const file = await loadFile(eventsUrl, fetch)

  let stopped = false
  let delivered = 0
  let failure: unknown
  const deliver: Deliver = async (note, ttl) => {
    if (stopped) return false
    try {
      const status = await send(subscription, note, ttl)
      if (status === 404 || status === 410) {
        runtime.goneEndpoint = subscription.endpoint
        stopped = true
      }
      const ok = status >= 200 && status < 300
      if (ok) delivered++
      return ok
    } catch {
      return false
    }
  }

  let saved = raw ?? JSON.stringify(emptyRuntime())
  const save = async () => {
    const next = JSON.stringify(runtime)
    if (next === saved) return
    try {
      // Inzwischen "Push aus"? Dann nichts wieder anlegen.
      if (!await readUser(kv)) {
        stopped = true
        await dropRuntime(kv)
        return
      }
      await kv.put('runtime', next)
      saved = next
    } catch (error) {
      // Ohne gesicherten Stand käme jede weitere Meldung im nächsten Lauf erneut.
      stopped = true
      failure = error
    }
  }
  const checkpoint = async () => {
    if (!delivered) return
    delivered = 0
    await save()
  }

  const t = now.getTime()
  runtime.sent = Object.fromEntries(
    Object.entries(runtime.sent).filter(([, at]) => t - Date.parse(at) <= KEEP_SENT_MS))

  const readable = file !== null && !Number.isNaN(Date.parse(file.generatedAt))
  if (readable) runtime.seen.generatedAt = file.generatedAt
  // Noch nie ein Datenstand: ab jetzt zählen, sonst bliebe der Wächter stumm.
  else runtime.seen.generatedAt ??= now.toISOString()

  if (file) {
    for (const r of due(reminders(file, user), runtime.sent, now)) {
      const ok = await deliver({ title: r.title, body: r.body, tag: r.key, raceId: r.raceId },
        (Date.parse(r.until) - t) / 1000)
      if (ok) runtime.sent[r.key] = now.toISOString()
    }
    await checkpoint()
    await changes(file, user, runtime.seen, now, deliver)
    await checkpoint()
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

  await save()
  // Nach außen sichtbar machen (Cloudflare zählt den Aufruf als Fehler).
  if (failure) throw failure
}
