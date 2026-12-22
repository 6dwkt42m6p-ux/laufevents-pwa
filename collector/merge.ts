/** Vorrang offiziell > Drittquelle > Schätzung, Widersprüche, Plausibilität und Aufbau der events.json. */
import { estimateNext, phase } from '../shared/status'
import { isDateOnly, startOf } from '../shared/time'
import type { Edition, EventsFile, Fact, FeeTier, Level, Race, SourceStatus, When } from '../shared/types'
import type { Found } from './sources/match'

const RANK: Record<Level, number> = { official: 2, 'third-party': 1, estimated: 0 }
const FIELDS = ['raceDay', 'mode', 'opens', 'closes', 'draw', 'paymentDue', 'fees', 'soldOut'] as const
type Field = (typeof FIELDS)[number]
type Bag = Partial<Record<Field, Fact<unknown>>>

/** Ziehung gegen Ergebnis-Mail bzw. Läufe an zwei Tagen: so viele Tage Abstand sind kein Widerspruch. */
const TOLERANCE: Partial<Record<Field, number>> = { draw: 2, raceDay: 1 }

/** So weit vor dem geschätzten Anmeldestart entsteht die Folgeausgabe auch bei noch laufendem Fenster. */
const LEAD_MS = 120 * 86_400_000

/** Reines Datum und Zeitpunkt am selben Tag widersprechen sich nicht; ein Einzelpreis darf Teil der Stufen sein. */
function agrees(a: unknown, b: unknown, field?: Field): boolean {
  const days = field && TOLERANCE[field]
  if (days && typeof a === 'string' && typeof b === 'string') {
    return Math.abs(Date.parse(a.slice(0, 10)) - Date.parse(b.slice(0, 10))) <= days * 86_400_000
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    const [x, y] = [a, b].map((list) => (list as FeeTier[]).map((t) => `${t.amount} ${t.currency}`))
    return x.every((v) => y.includes(v)) || y.every((v) => x.includes(v))
  }
  if (typeof a === 'string' && typeof b === 'string' && /^\d{4}-/.test(a)) {
    return isDateOnly(a) || isDateOnly(b) ? a.slice(0, 10) === b.slice(0, 10) : Date.parse(a) === Date.parse(b)
  }
  return a === b
}

const newest = <T>(a: Fact<T>, b: Fact<T>) => b.checkedAt.localeCompare(a.checkedAt)
const precision = (value: unknown) => (typeof value === 'string' && value.includes('T') ? 1 : 0)

function flagged<T>(fact: Fact<T>, conflict: boolean): Fact<T> {
  const out = { ...fact }
  delete out.conflict
  return conflict ? { ...out, conflict: true } : out
}

export function mergeFact<T>(
  prev: Fact<T> | undefined, next: Fact<T>[], field?: Field, failed = new Set<string>(),
): Fact<T> | undefined {
  if (!next.length) return prev
  const top = Math.max(...next.map((f) => RANK[f.level]))
  const differs = (chosen: Fact<T>) => (f: Fact<T>) => f.level !== 'estimated' && !agrees(chosen.value, f.value, field)
  // Eine ausgefallene bessere Quelle: der letzte gute Wert bleibt.
  if (prev && RANK[prev.level] > top) return flagged(prev, next.some(differs(prev)))

  const candidates = next.filter((f) => RANK[f.level] === top)
    .sort((a, b) => precision(b.value) - precision(a.value) || newest(a, b))
  if (prev && RANK[prev.level] === top) {
    // Später geprüft als alles Neue (Regel ausgefallen oder ohne Treffer): der letzte gute Wert bleibt.
    const newer = candidates.every((f) => newest(prev, f) < 0)
    // Drittquellen tragen immer das Datum des Laufs, hier zählt der Ausfall der bisherigen Quelle.
    const lost = top === RANK['third-party'] && failed.has(prev.source) && !agrees(prev.value, candidates[0].value, field)
    if (newer || lost) return flagged(prev, next.some(differs(prev)))
  }
  const united = candidates.every((f) => agrees(candidates[0].value, f.value, field))
  let chosen = candidates[0]
  if (!united && top === RANK.official) chosen = [...candidates].sort(newest)[0]
  else if (!united && prev && RANK[prev.level] === top) chosen = prev
  return flagged(chosen, !united || next.some(differs(chosen)))
}

/**
 * „Ausverkauft“ ist flüchtig: jedes aktuelle true gewinnt, ein früheres gilt nur weiter,
 * solange seine Quelle ausgefallen ist (dann hat sie nichts Neues gemeldet).
 */
function mergeSoldOut(prev: Fact<boolean> | undefined, next: Fact<boolean>[], failed: Set<string>) {
  const sold = next.filter((f) => f.value).sort((a, b) => RANK[b.level] - RANK[a.level])[0]
  if (sold) return flagged(sold, false)
  return prev?.value && failed.has(prev.source) ? prev : undefined
}

/** Plausible Startgebühr je Währung (von, bis); andere Währungen werden verworfen. */
const FEE_LIMITS: Record<string, [number, number]> = {
  ...Object.fromEntries(['EUR', 'USD', 'GBP', 'AUD'].map((c) => [c, [10, 1000]])),
  ...Object.fromEntries(['DKK', 'SEK', 'NOK', 'CZK', 'ZAR'].map((c) => [c, [100, 10_000]])),
  JPY: [1000, 100_000],
}
const plausibleFee = ({ amount, currency }: FeeTier) => {
  const limits = FEE_LIMITS[currency]
  return limits !== undefined && amount >= limits[0] && amount <= limits[1]
}

const later = (a: When, b: When) =>
  isDateOnly(a) || isDateOnly(b) ? a.slice(0, 10) > b.slice(0, 10) : Date.parse(a) > Date.parse(b)

/** Verstöße als „feld: Grund“; das genannte Feld ist das zu verwerfende. */
export function plausible(e: Edition, race: Race): string[] {
  const out: string[] = []
  const at = (field: 'opens' | 'closes' | 'draw') => e[field]?.value
  const [opens, closes, draw] = [at('opens'), at('closes'), at('draw')]
  const raceDay = e.raceDay?.value
  if (raceDay && raceDay.slice(0, 4) !== String(e.year)) out.push(`raceDay: nicht im Jahr ${e.year} (${race.id})`)
  if (opens && closes && later(opens, closes)) out.push('closes: vor der Öffnung')
  else if (closes && raceDay && later(closes, raceDay)) out.push('closes: nach dem Lauftag')
  const before = closes ?? opens
  if (draw && before && later(before, draw)) out.push('draw: vor dem Fensterende')
  if (e.fees?.value.some((t) => !plausibleFee(t))) out.push('fees: Betrag oder Währung unplausibel')
  return out
}

/** Unplausible Werte durch den letzten guten ersetzen oder streichen und zur Prüfung vormerken. */
function reject(e: Edition, race: Race, prev: Edition | undefined, review: Set<string>) {
  const bag = e as Bag
  const restored = new Set<Field>()
  for (let found = plausible(e, race); found.length; found = plausible(e, race)) {
    for (const violation of found) {
      const field = violation.split(':')[0] as Field
      review.add(field)
      const old = (prev as Bag | undefined)?.[field]
      if (old && !restored.has(field)) { bag[field] = old; restored.add(field) } else delete bag[field]
    }
  }
}

const isEstimate = (e: Edition) => FIELDS.every((f) => !e[f] || e[f].level === 'estimated')
const known = (e: Edition) => [e.opens, e.closes].some((f) => f && f.level !== 'estimated')

/**
 * Ergänzt je Lauf die Folgeausgabe, solange sie keinen Termin hat: aus dem letzten geschlossenen Fenster, oder aus
 * einem laufenden ohne bekanntes Ende, sobald der geschätzte Start höchstens LEAD_MS entfernt ist.
 */
function addEstimates(editions: Map<string, Edition>, races: Race[], now: Date) {
  for (const race of races) {
    const base = [...editions.values()].filter((e) => e.raceId === race.id && known(e)).sort((a, b) => b.year - a.year)[0]
    if (!base) continue
    const state = phase(base, race, now)
    const over = ['closed', 'sold-out', 'drawing'].includes(state)
    if (!over && !(state === 'open' && !base.closes)) continue
    const next = estimateNext(base, now.toISOString())
    if (!next.opens && !next.closes) continue
    if (!over && !(next.opens && startOf(next.opens.value, race.tz).getTime() - now.getTime() <= LEAD_MS)) continue
    const target = editions.get(next.id)
    editions.set(next.id, target ? { ...next, ...target } : next)
  }
}

interface Parts { raceId: string; year: number; catalog: Edition[]; found: Found[]; prev?: Edition }

export function buildFile(input: {
  races: Race[]; catalog: Edition[]; previous: EventsFile | null; found: Found[]; sources: SourceStatus[]; now: Date
}): { file: EventsFile; suggestions: Found[] } {
  const { races, now } = input
  const byRace = new Map(races.map((r) => [r.id, r]))
  const parts = new Map<string, Parts>()
  const part = (raceId: string, year: number) => {
    const id = `${raceId}-${year}`
    const entry = parts.get(id) ?? { raceId, year, catalog: [], found: [] }
    parts.set(id, entry)
    return entry
  }
  for (const e of input.catalog) if (byRace.has(e.raceId)) part(e.raceId, e.year).catalog.push(e)
  // Reine Schätzungs-Ausgaben gar nicht erst anlegen.
  for (const e of input.previous?.editions ?? []) if (byRace.has(e.raceId) && !isEstimate(e)) part(e.raceId, e.year).prev = e
  const suggestions = new Map<string, Found>()
  for (const f of input.found) {
    if (!f.raceId) suggestions.set(`${f.name.toLowerCase()}|${f.distance}`, f)
    else if (byRace.has(f.raceId)) part(f.raceId, Number(f.raceDay.slice(0, 4))).found.push(f)
  }

  const failed = new Set(input.sources.filter((s) => !s.ok).map((s) => s.url))
  const editions = new Map<string, Edition>()
  for (const [id, { raceId, year, catalog, found, prev }] of parts) {
    const edition: Edition = { id, raceId, year }
    for (const field of FIELDS) {
      const next: Fact<unknown>[] = catalog.flatMap((e) => (e as Bag)[field] ?? [])
      for (const f of found) {
        if (field === 'raceDay') next.push({ value: f.raceDay, source: f.source, level: 'third-party', checkedAt: now.toISOString() })
        else if (field !== 'paymentDue' && f.patch[field]) next.push(f.patch[field])
      }
      const old = (prev as Bag | undefined)?.[field]
      // Alte Schätzwerte nie fortschreiben: sie werden unten neu berechnet, sonst überlebten sie den echten Termin.
      const last = old?.level === 'estimated' ? undefined : old
      const merged = field === 'soldOut'
        ? mergeSoldOut(last as Fact<boolean> | undefined, next as Fact<boolean>[], failed)
        : mergeFact(last, next, field, failed)
      if (merged) (edition as Bag)[field] = merged
    }
    const note = catalog.find((e) => e.raceDayNote)?.raceDayNote
    if (note) edition.raceDayNote = note
    const review = new Set(catalog.flatMap((e) => e.needsReview ?? []))
    reject(edition, byRace.get(raceId)!, prev, review)
    if (review.size) edition.needsReview = [...review].sort()
    editions.set(id, edition)
  }
  addEstimates(editions, races, now)

  return {
    file: {
      version: 1, generatedAt: now.toISOString(), races,
      editions: [...editions.values()].sort((a, b) => a.id.localeCompare(b.id)), sources: input.sources,
    },
    suggestions: [...suggestions.values()],
  }
}
