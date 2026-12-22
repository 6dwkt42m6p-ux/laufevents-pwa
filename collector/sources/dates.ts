/** Prüfung und Aufbau von Datumswerten aus fremden Seiten: nichts Ungültiges durchlassen. */
import { localIso } from '../../shared/time'

/** 'YYYY-MM-DD' oder undefined, wenn es den Tag nicht gibt. */
export function isoDay(year: number, month: number, day: number): string | undefined {
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return undefined
  return d.toISOString().slice(0, 10)
}

export const validDay = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && isoDay(+s.slice(0, 4), +s.slice(5, 7), +s.slice(8)) === s

/** Uhrzeit 'HH:MM' am Ortstag als Zeitpunkt mit Offset der Zeitzone. */
export function withTime(day: string, time: string, tz: string): string | undefined {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time)
  return m ? localIso(day, Number(m[1]), Number(m[2]), tz) : undefined
}

/** Reines Datum oder Zeitpunkt mit Offset; 'Z' wird in den Offset des Laufs umgerechnet. */
export function toWhen(value: unknown, tz: string): string | undefined {
  if (validDay(value)) return value
  if (typeof value !== 'string') return undefined
  const m = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.exec(value)
  if (!m || !validDay(m[1]) || Number.isNaN(Date.parse(value))) return undefined
  if (m[4] !== 'Z') return value
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(value)).map((p) => [p.type, p.value]))
  return localIso(`${parts.year}-${parts.month}-${parts.day}`, Number(parts.hour), Number(parts.minute), tz)
}
