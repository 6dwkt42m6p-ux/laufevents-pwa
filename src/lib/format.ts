import { addDays, dayIn, endOf, isDateOnly } from '../../shared/time'
import type { Phase } from '../../shared/status'
import type { Fact, FeeTier, Level, Mode, When, WhenField } from '../../shared/types'

const HOME = 'Europe/Berlin'

export const PHASE_LABEL: Record<Phase, string> = {
  open: 'Anmeldung offen', upcoming: 'öffnet bald', drawing: 'wird ausgelost', closed: 'Anmeldung geschlossen',
  'sold-out': 'ausverkauft', unknown: 'Termin noch nicht bekannt',
}
export const FIELD_LABEL: Record<WhenField, string> = {
  opens: 'Anmeldung öffnet', closes: 'Anmeldung endet', draw: 'Auslosung', paymentDue: 'Zahlungsfrist',
}
export const MODE_LABEL: Record<Mode, string> = {
  lottery: 'Auslosung', 'first-come': 'Wer zuerst kommt', qualification: 'Qualifikationszeit nötig',
}

const dateFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' })
const weekday = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short' })
const clock = new Intl.DateTimeFormat('de-DE', { timeZone: HOME, hour: '2-digit', minute: '2-digit' })

const germanDay = (day: string) => dateFormat.format(new Date(`${day}T00:00:00Z`))
export const formatDay = (day: string) => `${weekday.format(new Date(`${day}T00:00:00Z`))} ${germanDay(day)}`

export function formatWhen(when: When, level?: Level): string {
  const prefix = level === 'estimated' ? 'ca. ' : ''
  if (isDateOnly(when)) return prefix + germanDay(when) + (prefix ? '' : ', Uhrzeit unbekannt')
  return `${prefix}${germanDay(dayIn(when, HOME))}, ${clock.format(new Date(when))} Uhr (deutsche Zeit)`
}

/** Abstand in Kalendertagen (deutsche Zeit); bei bekannter Uhrzeit unter 24 h in Stunden oder Minuten. */
export function countdown(when: When, now: Date): string {
  if (!isDateOnly(when)) {
    const minutes = Math.ceil((Date.parse(when) - now.getTime()) / 60_000)
    if (minutes > 0 && minutes < 60) return `in ${minutes} Min.`
    if (minutes > 0 && minutes < 24 * 60) return `in ${Math.floor(minutes / 60)} Std.`
  }
  const today = dayIn(now.toISOString(), HOME)
  const day = dayIn(when, HOME)
  // Übersee: Der Tag kann in Deutschland schon vorbei sein, am Ort aber noch laufen.
  if (day <= today) return 'heute'
  if (day === addDays(today, 1)) return 'morgen'
  return `in ${Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000)} Tagen`
}

export function levelLabel(fact: Fact<unknown>, review = false): string {
  if (review || fact.conflict) return 'prüfen'
  return { official: 'offiziell', 'third-party': 'Drittquelle', estimated: 'ca.' }[fact.level]
}

export function formatAmount({ amount, currency }: FeeTier): string {
  try {
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency, minimumFractionDigits: 0 }).format(amount)
  } catch {
    return `${amount} ${currency}`
  }
}

/** Aktuell gültige Preisstufe: die früheste, deren Frist noch läuft, sonst die ohne Frist. */
export function formatFee(tiers: FeeTier[], tz: string, now: Date): string | null {
  const end = (t: FeeTier) => (t.until ? endOf(t.until, tz).getTime() : Infinity)
  const current = tiers.filter((t) => end(t) > now.getTime()).sort((a, b) => end(a) - end(b))[0]
  return current ? formatAmount(current) : null
}

/** Nur https-Adressen aus den Daten werden verlinkt. */
export function safeUrl(url: string | undefined): string | undefined {
  try {
    return url && new URL(url).protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

const regions = new Intl.DisplayNames(['de'], { type: 'region' })
/** ISO-Kürzel als deutscher Ländername; ausgeschriebene Namen bleiben. */
export const countryName = (country: string) => (/^[A-Z]{2}$/.test(country) ? regions.of(country) ?? country : country)

export const distanceLabel = (distance: string) => (distance === 'HM' ? 'Halbmarathon' : 'Marathon')

export const conflictText = ({ name, days }: { name: string; days: number }) =>
  days === 0 ? `Am selben Tag wie ${name}` : `Nur ${days} ${days === 1 ? 'Tag' : 'Tage'} Abstand zu ${name}`
