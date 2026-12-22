import type { When } from './types'
export const isDateOnly = (w: When) => /^\d{4}-\d{2}-\d{2}$/.test(w)
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10)
}
function offsetMs(at: Date, tz: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric',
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
  isDateOnly(w) ? w : new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(w))
export const startOf = (w: When, tz: string) => isDateOnly(w) ? zoned(w, 0, tz) : new Date(w)
export const endOf = (w: When, tz: string) => isDateOnly(w) ? zoned(addDays(w, 1), 0, tz) : new Date(w)
