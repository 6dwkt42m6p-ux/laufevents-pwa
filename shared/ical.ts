/** Bausteine für Kalenderdateien (RFC 5545). */
import { addDays, isDateOnly } from './time'
import type { When } from './types'

export interface CalendarEvent {
  uid: string; title: string; when: When; description: string; url?: string
  /** Auslöser relativ zum Beginn, z. B. '-PT15M'; bei Tagesterminen relativ zu 0:00 Uhr. */
  alarms: string[]
  /** Dauer bei Terminen mit Uhrzeit; ohne Angabe ein Zeitpunkt. */
  minutes?: number
}

const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
const utc = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '')
const date = (day: string) => day.replaceAll('-', '')
/** Länge eines Zeichens in UTF-8. */
function octets(char: string): number {
  const code = char.codePointAt(0)!
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
}

/** Faltet auf höchstens 75 Oktette je Zeile, ohne Zeichen zu zerschneiden. */
function fold(line: string): string {
  let out = ''
  let size = 0
  for (const char of line) {
    const bytes = octets(char)
    if (size + bytes > 75) { out += '\r\n '; size = 1 }
    out += char
    size += bytes
  }
  return out
}

/** stamp: Stand der Daten als ISO-Zeitpunkt. */
export function buildCalendar(name: string, events: CalendarEvent[], stamp: string): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//laufevents//collector//DE', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${escape(name)}`]
  for (const e of events) {
    const at = Date.parse(e.when)
    const when = isDateOnly(e.when)
      ? [`DTSTART;VALUE=DATE:${date(e.when)}`, `DTEND;VALUE=DATE:${date(addDays(e.when, 1))}`]
      : [`DTSTART:${utc(at)}`, ...(e.minutes ? [`DTEND:${utc(at + e.minutes * 60_000)}`] : [])]
    lines.push(
      'BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${utc(Date.parse(stamp))}`, ...when,
      `SUMMARY:${escape(e.title)}`, `DESCRIPTION:${escape(e.description)}`, ...(e.url ? [`URL:${e.url}`] : []),
      ...e.alarms.flatMap((trigger) => [
        'BEGIN:VALARM', `TRIGGER:${trigger}`, 'ACTION:DISPLAY', `DESCRIPTION:${escape(e.title)}`, 'END:VALARM',
      ]),
      'END:VEVENT',
    )
  }
  // Ohne Termine braucht die Datei trotzdem einen Bestandteil (RFC 5545, 3.6).
  if (!events.length) {
    lines.push('BEGIN:VTIMEZONE', 'TZID:UTC', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0000',
      'TZOFFSETTO:+0000', 'END:STANDARD', 'END:VTIMEZONE')
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(fold).join('\r\n')}\r\n`
}
