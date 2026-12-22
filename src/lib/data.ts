import { conflicts, nextMoment, phase } from '../../shared/status'
import { startOf } from '../../shared/time'
import type { Edition, EventsFile, Race, UserState } from '../../shared/types'

const DAY_MS = 86_400_000

type Obj = Record<string, unknown>
const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const isText = (x: unknown) => typeof x === 'string'
const objects = (x: unknown) => (Array.isArray(x) ? x.filter(isObject) : [])

const isDay = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x))
const isWhen = (x: unknown) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) && !Number.isNaN(Date.parse(x))
const isFee = (x: unknown) => isObject(x) && typeof x.amount === 'number' && isText(x.currency) &&
  (x.until === undefined || isWhen(x.until)) && (x.note === undefined || isText(x.note))

const FACTS: Record<string, (value: unknown) => boolean> = {
  raceDay: isDay, mode: (v) => ['lottery', 'first-come', 'qualification'].includes(v as string),
  opens: isWhen, closes: isWhen, draw: isWhen, paymentDue: isWhen,
  fees: (v) => Array.isArray(v) && v.every(isFee), soldOut: (v) => typeof v === 'boolean',
}

function toRace(r: Obj): Race | null {
  if (!['id', 'name', 'city', 'country', 'tz', 'url'].every((k) => isText(r[k]))) return null
  try { new Intl.DateTimeFormat('de-DE', { timeZone: r.tz as string }) } catch { return null }
  return {
    ...(r as unknown as Race),
    alternatives: objects(r.alternatives).filter((a) => isText(a.text)) as unknown as Race['alternatives'],
    checklist: Array.isArray(r.checklist) ? r.checklist.filter(isText) as string[] : [],
  }
}

function toEdition(e: Obj): Edition | null {
  if (!isText(e.id) || !isText(e.raceId) || typeof e.year !== 'number') return null
  const out: Obj = { id: e.id, raceId: e.raceId, year: e.year }
  for (const [field, valid] of Object.entries(FACTS)) {
    const fact = e[field]
    if (isObject(fact) && isText(fact.source) && isText(fact.level) && valid(fact.value)) out[field] = fact
  }
  if (isText(e.raceDayNote)) out.raceDayNote = e.raceDayNote
  if (Array.isArray(e.needsReview)) out.needsReview = e.needsReview.filter(isText)
  return out as unknown as Edition
}

/** Prüft die Datei; defekte Läufe und Werte fallen einzeln weg, statt die App abstürzen zu lassen. */
export function parseEvents(raw: unknown): EventsFile | null {
  if (!isObject(raw) || raw.version !== 1 || !isText(raw.generatedAt) ||
    !Array.isArray(raw.races) || !Array.isArray(raw.editions)) return null
  return {
    version: 1,
    generatedAt: raw.generatedAt as string,
    races: objects(raw.races).map(toRace).filter((r) => r !== null),
    editions: objects(raw.editions).map(toEdition).filter((e) => e !== null),
    sources: objects(raw.sources) as unknown as EventsFile['sources'],
  }
}

export async function loadEvents(url: string, get: (url: string) => Promise<Response> = (u) => fetch(u)) {
  try {
    const res = await get(url)
    return res.ok ? parseEvents(await res.json()) : null
  } catch {
    return null
  }
}

export const isStale = (file: EventsFile, now: Date) => !(now.getTime() - Date.parse(file.generatedAt) <= 2 * DAY_MS)

export interface Entry { race: Race; edition: Edition }

const own = (editions: Edition[], race: Race) =>
  editions.filter((e) => e.raceId === race.id).sort((a, b) => a.year - b.year)

/** Ausgaben, deren Lauftag noch nicht erreicht ist. */
export const upcomingEditions = (editions: Edition[], race: Race, now: Date) =>
  own(editions, race).filter((e) => !(e.raceDay && now >= startOf(e.raceDay.value, race.tz)))

/** Alle Ausgaben eines Laufs: kommende zuerst, vergangene danach (neueste vorn). */
export function listEditions(editions: Edition[], race: Race, now: Date) {
  const ahead = upcomingEditions(editions, race, now)
  return [...ahead, ...own(editions, race).filter((e) => !ahead.includes(e)).reverse()]
}

const isEstimated = (e: Edition) => (e.opens ?? e.closes ?? e.raceDay)?.level === 'estimated'

/**
 * Was die Karte eines Laufs zeigt: offen, sonst in Auslosung. Ist die aktuelle Ausgabe zu und die nächste
 * geschätzt, beide (followUp). Sonst die mit dem nächsten Termin, dann die mit dem nächsten Lauftag.
 */
export function cardEditions(editions: Edition[], race: Race, now: Date): { edition?: Edition; followUp?: Edition } {
  const ahead = upcomingEditions(editions, race, now)
  const [current, next] = ahead
  if (!current) return { edition: own(editions, race).at(-1) }
  const running = ahead.find((e) => phase(e, race, now) === 'open') ?? ahead.find((e) => phase(e, race, now) === 'drawing')
  if (running) return { edition: running }
  if (next && isEstimated(next) && ['closed', 'sold-out'].includes(phase(current, race, now))) {
    return { edition: current, followUp: next }
  }
  const dated = ahead.map((edition) => ({ edition, at: momentTime(edition, race, now) })).sort((a, b) => a.at - b.at)
  return { edition: dated[0].at < Number.MAX_SAFE_INTEGER ? dated[0].edition : current }
}

/** Zeitpunkt des nächsten Termins zum Sortieren; ohne Termin ganz hinten. */
export function momentTime(edition: Edition | undefined, race: Race, now: Date): number {
  const next = edition && nextMoment(edition, race, now)
  return next ? startOf(next.when, race.tz).getTime() : Number.MAX_SAFE_INTEGER
}

export function groupNow(file: EventsFile, hidden: string[], now: Date) {
  const races = new Map(file.races.map((r) => [r.id, r]))
  const groups: Record<'open' | 'soon' | 'drawing', Entry[]> = { open: [], soon: [], drawing: [] }
  for (const edition of file.editions) {
    const race = races.get(edition.raceId)
    if (!race || hidden.includes(race.id)) continue
    const state = phase(edition, race, now)
    if (state === 'open') groups.open.push({ race, edition })
    if (state === 'drawing') groups.drawing.push({ race, edition })
    if (state !== 'upcoming' || !edition.opens ||
      startOf(edition.opens.value, race.tz).getTime() - now.getTime() > 60 * DAY_MS) continue
    // Läuft die Vorausgabe noch, bleibt sie allein die Ausgabe des Laufs.
    const shadowed = edition.opens.level === 'estimated' && file.editions.some(
      (e) => e.raceId === race.id && e.year < edition.year && phase(e, race, now) === 'open')
    if (!shadowed) groups.soon.push({ race, edition })
  }
  const at = ({ race, edition }: Entry) => momentTime(edition, race, now)
  for (const list of Object.values(groups)) list.sort((a, b) => at(a) - at(b))
  return groups
}

export interface Conflict { name: string; days: number; estimated: boolean }

/** Zu nahe Läufe mit Status beworben oder Platz. */
export function raceConflicts(file: EventsFile, user: UserState, edition: Edition): Conflict[] {
  if (!edition.raceDay) return []
  const others = file.editions.flatMap((e) => {
    const status = user.status[e.id]
    return e.id !== edition.id && e.raceDay && (status === 'applied' || status === 'accepted')
      ? [{ editionId: e.id, day: e.raceDay.value }] : []
  })
  return conflicts(edition.raceDay.value, others).map(({ editionId, days }) => {
    const other = file.editions.find((e) => e.id === editionId)!
    return {
      name: file.races.find((r) => r.id === other.raceId)?.name ?? other.raceId, days,
      estimated: [edition, other].some((e) => e.raceDay?.level === 'estimated'),
    }
  })
}

export type Route = { view: 'now' | 'all' | 'mine' | 'settings' } | { view: 'race'; raceId: string }

export function parseRoute(hash: string): Route {
  const [first, second] = hash.replace(/^#\/?/, '').split('/')
  if (first === 'lauf' && second) {
    try { return { view: 'race', raceId: decodeURIComponent(second) } } catch { return { view: 'now' } }
  }
  const views: Record<string, 'all' | 'mine' | 'settings'> = { alle: 'all', meine: 'mine', einstellungen: 'settings' }
  return { view: views[first] ?? 'now' }
}
