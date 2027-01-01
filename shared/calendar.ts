/** Termine der markierten Läufe für den persönlichen Kalender. */
import { buildCalendar, type CalendarEvent } from './ical'
import { endOf, isDateOnly } from './time'
import type { Edition, EventsFile, Race, UserState, WhenField } from './types'

export type EventField = WhenField | 'raceDay'
export const EVENT_LABEL: Record<EventField, string> = {
  raceDay: 'Lauftag', opens: 'Anmeldung öffnet', closes: 'Anmeldung endet', draw: 'Auslosung', paymentDue: 'Zahlungsfrist',
}
export const isEventField = (x: string): x is EventField => Object.hasOwn(EVENT_LABEL, x)

const RELEVANT: Record<string, EventField[]> = {
  none: ['opens', 'closes', 'raceDay'],
  applied: ['draw', 'paymentDue', 'raceDay'],
  accepted: ['paymentDue', 'raceDay'],
  rejected: [],
}
const KEEP_MS = 30 * 24 * 3_600_000

// Der dringendste Hinweis zuerst: Kalender-Apps zeigen teils nur die ersten.
// Tagestermine zählen ab 0:00 Uhr: -PT15H ist 9:00 Uhr am Vortag.
const DEADLINE = { timed: ['-P1D', '-P3D'], day: ['-PT15H', '-P2DT15H'] }
const ALARMS: Record<EventField, { timed: string[]; day: string[] }> = {
  opens: { timed: ['-PT15M', '-P1D', '-P7D'], day: ['PT7H', '-PT15H', '-P6DT15H'] },
  closes: DEADLINE,
  paymentDue: DEADLINE,
  draw: { timed: ['-PT1H'], day: ['PT9H'] },
  raceDay: { timed: [], day: [] },
}

function toEvent(edition: Edition, race: Race, field: EventField): CalendarEvent | null {
  const fact = edition[field]
  if (!fact) return null
  const estimated = fact.level === 'estimated'
  const day = isDateOnly(fact.value)
  const notes = [
    estimated && 'Termin geschätzt, noch nicht bestätigt.',
    !estimated && day && field !== 'raceDay' && 'Uhrzeit unbekannt.',
    `Zum Veranstalter: ${race.url}`,
    `Quelle: ${fact.source}`,
  ]
  return {
    uid: `${edition.id}-${field}@laufevents`, when: fact.value, url: race.url,
    title: `${estimated ? 'ca. ' : ''}${race.name}: ${EVENT_LABEL[field]}`,
    description: notes.filter(Boolean).join('\n'),
    alarms: estimated ? ['-P6DT15H'] : ALARMS[field][day ? 'day' : 'timed'],
    ...(field === 'opens' && { minutes: 30 }),
  }
}

/** Kalender der Favoriten und der Ausgaben mit Status. */
export function userCalendar(file: EventsFile, user: UserState, now: Date): string {
  const races = new Map(file.races.map((r) => [r.id, r]))
  const events = file.editions.flatMap((e) => {
    const race = races.get(e.raceId)
    const status = Object.hasOwn(user.status, e.id) ? user.status[e.id] : undefined
    if (!race || (!status && !user.favorites.includes(race.id))) return []
    const fields = !status && e.soldOut?.value ? ['raceDay' as const] : RELEVANT[status ?? 'none']
    return fields.flatMap((field) => {
      const fact = e[field]
      if (!fact || (fact.level === 'estimated' && field !== 'opens')) return []
      if (endOf(fact.value, race.tz).getTime() < now.getTime() - KEEP_MS) return []
      return toEvent(e, race, field) ?? []
    })
  })
  return buildCalendar('Meine Laufevents', events, file.generatedAt)
}

/** Ein einzelner bestätigter Termin; eigene UID, damit er dem Abo nicht in die Quere kommt. */
export function singleEvent(file: EventsFile, editionId: string, field: EventField): string | null {
  const edition = file.editions.find((e) => e.id === editionId)
  const race = edition && file.races.find((r) => r.id === edition.raceId)
  if (!race || edition[field]?.level === 'estimated') return null
  const event = toEvent(edition, race, field)
  return event && buildCalendar('Laufevents', [{ ...event, uid: `einzeln-${event.uid}` }], file.generatedAt)
}
