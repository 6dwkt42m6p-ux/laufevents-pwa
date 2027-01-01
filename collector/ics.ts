/** Öffentliches Kalender-Abo mit allen Terminen der events.json. */
import { EVENT_LABEL, type EventField } from '../shared/calendar'
import { buildCalendar, type CalendarEvent } from '../shared/ical'
import type { EventsFile } from '../shared/types'

const FIELDS: EventField[] = ['raceDay', 'opens', 'closes', 'draw', 'paymentDue']

export function toIcs(file: EventsFile): string {
  const races = new Map(file.races.map((r) => [r.id, r]))
  const events = file.editions.flatMap((e) => FIELDS.flatMap((field): CalendarEvent[] => {
    const race = races.get(e.raceId)
    const fact = e[field]
    return race && fact ? [{
      uid: `${e.id}-${field}@laufevents`, when: fact.value, alarms: ['-P1D'],
      title: `${fact.level === 'estimated' ? 'ca. ' : ''}${race.name}: ${EVENT_LABEL[field]}`,
      description: `Quelle: ${fact.source}`,
    }] : []
  }))
  return buildCalendar('Laufevents', events, file.generatedAt)
}
