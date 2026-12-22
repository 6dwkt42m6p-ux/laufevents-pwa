/** Kalender-Abo (RFC 5545) mit allen Terminen der events.json. */
import { addDays, isDateOnly } from '../shared/time'
import type { EventsFile } from '../shared/types'

const LABELS = {
  raceDay: 'Lauftag', opens: 'Anmeldung öffnet', closes: 'Anmeldung endet', draw: 'Auslosung', paymentDue: 'Zahlungsfrist',
} as const

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '')
const date = (day: string) => day.replaceAll('-', '')

/** Faltet auf höchstens 75 Oktette je Zeile, ohne Zeichen zu zerschneiden. */
function fold(line: string): string {
  const encoder = new TextEncoder()
  let out = ''
  let size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > 75) { out += '\r\n '; size = 1 }
    out += char
    size += bytes
  }
  return out
}

export function toIcs(file: EventsFile): string {
  const races = new Map(file.races.map((r) => [r.id, r]))
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//laufevents//collector//DE', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Laufevents']
  for (const e of file.editions) {
    const race = races.get(e.raceId)
    if (!race) continue
    for (const [field, label] of Object.entries(LABELS) as [keyof typeof LABELS, string][]) {
      const fact = e[field]
      if (!fact) continue
      const title = `${fact.level === 'estimated' ? 'ca. ' : ''}${race.name}: ${label}`
      const when = isDateOnly(fact.value)
        ? [`DTSTART;VALUE=DATE:${date(fact.value)}`, `DTEND;VALUE=DATE:${date(addDays(fact.value, 1))}`]
        : [`DTSTART:${utc(fact.value)}`]
      lines.push(
        'BEGIN:VEVENT', `UID:${e.id}-${field}@laufevents`, `DTSTAMP:${utc(file.generatedAt)}`, ...when,
        `SUMMARY:${escape(title)}`, `DESCRIPTION:${escape(`Quelle: ${fact.source}`)}`,
        'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${escape(title)}`, 'END:VALARM', 'END:VEVENT',
      )
    }
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(fold).join('\r\n')}\r\n`
}
