import type { When } from './types'
export const isDateOnly = (w: When) => /^\d{4}-\d{2}-\d{2}$/.test(w)
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}
// Formatter wiederverwenden: der Aufbau ist teuer, der Worker hat nur 10 ms CPU je Aufruf.
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(locale: string, timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}|${Object.values(options).join()}`
  let found = formatters.get(key)
  if (!found) formatters.set(key, found = new Intl.DateTimeFormat(locale, { timeZone, ...options }))
  return found
}
/** Uhrzeit 'HH:MM' in deutscher Zeit. */
export const germanTime = (w: When) =>
  formatter('de-DE', 'Europe/Berlin', { hour: '2-digit', minute: '2-digit' }).format(new Date(w))
/** Vergleichbare Form: derselbe Zeitpunkt ergibt denselben Text, reine Daten bleiben Text. */
export function instant(w: When): string {
  const at = isDateOnly(w) ? NaN : Date.parse(w)
  return Number.isNaN(at) ? w : new Date(at).toISOString()
}
function offsetMs(at: Date, tz: string): number {
  const p = Object.fromEntries(formatter('en-US', tz, { hourCycle: 'h23', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(at).map(x => [x.type, Number(x.value)]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000
}
/** Ortszeit in tz als Zeitpunkt. Zweiter Durchlauf korrigiert Tage mit Zeitumstellung. */
export function zoned(day: string, hour: number, tz: string): Date {
  const local = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`)
  const first = local - offsetMs(new Date(local), tz)
  return new Date(local - offsetMs(new Date(first), tz))
}
/** Ortszeit in tz als ISO-Text mit deren Offset (nie 'Z'): die ersten 10 Zeichen bleiben das Ortsdatum. */
export function localIso(day: string, hour: number, minute: number, tz: string): string {
  const at = new Date(zoned(day, hour, tz).getTime() + minute * 60_000)
  const total = Math.round(offsetMs(at, tz) / 60_000)
  const two = (n: number) => String(n).padStart(2, '0')
  const offset = `${total < 0 ? '-' : '+'}${two(Math.floor(Math.abs(total) / 60))}:${two(Math.abs(total) % 60)}`
  return `${day}T${two(hour)}:${two(minute)}:00${offset}`
}
export const dayIn = (w: When, tz: string) =>
  isDateOnly(w) ? w : formatter('en-CA', tz, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(w))
export const startOf = (w: When, tz: string) => isDateOnly(w) ? zoned(w, 0, tz) : new Date(w)
export const endOf = (w: When, tz: string) => isDateOnly(w) ? zoned(addDays(w, 1), 0, tz) : new Date(w)
