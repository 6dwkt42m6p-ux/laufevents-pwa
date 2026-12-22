import { addDays, endOf, startOf } from './time'
import type { Edition, Fact, Race, When, WhenField } from './types'

export type Phase = 'open' | 'upcoming' | 'drawing' | 'closed' | 'sold-out' | 'unknown'

const raceDayReached = (e: Edition, race: Race, now: Date) =>
  e.raceDay !== undefined && now >= startOf(e.raceDay.value, race.tz)

/**
 * Anmeldestand einer Ausgabe. Reihenfolge: ab Lauftag 'closed', dann 'sold-out', dann das Fenster.
 * Ohne closes gilt die Anmeldung nach opens als offen, außer die Auslosung ist schon vorbei.
 * Ein geschätztes opens oder closes ergibt nur 'upcoming' (vor opens) oder 'unknown'.
 */
export function phase(e: Edition, race: Race, now: Date): Phase {
  if (raceDayReached(e, race, now)) return 'closed'
  if (e.soldOut?.value) return 'sold-out'
  if (!e.opens && !e.closes) return 'unknown'
  if (e.opens && now < startOf(e.opens.value, race.tz)) return 'upcoming'
  // Eine Schätzung darf nicht wie eine offene Anmeldung oder laufende Auslosung aussehen.
  if (e.opens?.level === 'estimated' || e.closes?.level === 'estimated') return 'unknown'
  const drawPending = e.draw && now < endOf(e.draw.value, race.tz)
  if (e.closes) {
    if (now < endOf(e.closes.value, race.tz)) return 'open'
    return e.mode?.value === 'lottery' && drawPending ? 'drawing' : 'closed'
  }
  return e.draw && !drawPending ? 'closed' : 'open'
}

/** Nächster noch bevorstehender Termin (Countdown-Ziel); ausverkauft zählt nur noch draw und paymentDue. */
export function nextMoment(e: Edition, race: Race, now: Date): { field: WhenField; when: When } | null {
  if (raceDayReached(e, race, now)) return null
  const fields: WhenField[] = e.soldOut?.value ? ['draw', 'paymentDue'] : ['opens', 'closes', 'draw', 'paymentDue']
  const upcoming = fields.flatMap((field) => {
    const when = e[field]?.value
    if (!when) return []
    const at = (field === 'opens' ? startOf : endOf)(when, race.tz)
    return at > now ? [{ field, when, at }] : []
  })
  upcoming.sort((a, b) => a.at.getTime() - b.at.getTime())
  return upcoming.length ? { field: upcoming[0].field, when: upcoming[0].when } : null
}

/** Schätzt die Folgeausgabe: Termine plus 364 Tage (gleicher Wochentag) als reines Datum, ohne Gebühren. */
export function estimateNext(prev: Edition, now: string): Edition {
  const year = prev.year + 1
  const next: Edition = { id: `${prev.raceId}-${year}`, raceId: prev.raceId, year }
  const estimate = <T>(fact: Fact<T>, value: T): Fact<T> =>
    ({ value, source: fact.source, level: 'estimated', checkedAt: now })
  // Die ersten 10 Zeichen sind das Datum in der Zeitzone des Laufs (Offset-Schreibweise).
  for (const field of ['raceDay', 'opens', 'closes', 'draw'] as const) {
    const fact = prev[field]
    if (fact) next[field] = estimate(fact, addDays(fact.value.slice(0, 10), 364))
  }
  // Ohne Verfahren verlöre die Schätzung 'drawing' und die Lotterie-Anzeige.
  if (prev.mode) next.mode = estimate(prev.mode, prev.mode.value)
  return next
}

/** Ausgaben, die weniger als 28 Tage vom Tag entfernt liegen; days ist der Abstand ohne Vorzeichen. */
export function conflicts(day: string, others: { editionId: string; day: string }[]): { editionId: string; days: number }[] {
  return others
    .map((o) => ({ editionId: o.editionId, days: Math.abs(Date.parse(o.day) - Date.parse(day)) / 86_400_000 }))
    .filter((o) => o.days < 28)
}
