import { addDays, dayIn, endOf, isDateOnly } from '../../shared/time'
import type { Phase } from '../../shared/status'
import type { Edition, Fact, FeeTier, Level, Mode, When, WhenField } from '../../shared/types'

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
const estimatePrefix = (level?: Level) => (level === 'estimated' ? 'ca. ' : '')
export const formatDay = (day: string, level?: Level) =>
  `${estimatePrefix(level)}${weekday.format(new Date(`${day}T00:00:00Z`))} ${germanDay(day)}`
/** Nur das Datum (deutsche Zeit), für knappe Zeilen. */
export const shortDay = (when: When, level?: Level) => estimatePrefix(level) + germanDay(dayIn(when, HOME))

const part = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...options })
  return (day: string) => format.format(new Date(`${day}T00:00:00Z`))
}
export const monthShort = part({ month: 'short' })
export const monthYear = part({ month: 'long', year: 'numeric' })

export function phaseLabel(phase: Phase, edition?: Edition): string {
  if (phase === 'upcoming' && edition?.opens?.level === 'estimated') return 'öffnet voraussichtlich'
  if (phase === 'unknown') {
    if ([edition?.opens, edition?.closes].some((f) => f?.level === 'estimated')) return 'Termin nur geschätzt'
    if (edition?.raceDay) return 'Anmeldetermin unbekannt'
  }
  return PHASE_LABEL[phase]
}

export function formatWhen(when: When, level?: Level): string {
  const prefix = estimatePrefix(level)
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

const INTERNATIONAL = /international|ohne .*wohnsitz|non-?resident|ausl(and|änd)/i
const BY_ENTRIES = /platz|teilnehmer/i
const tierEnd = (t: FeeTier, tz: string) => (t.until ? endOf(t.until, tz).getTime() : Infinity)

export const isExpired = (tier: FeeTier, tz: string, now: Date) => tierEnd(tier, tz) <= now.getTime()

/**
 * Gebühr in einer Zeile: gültige Stufe plus nächste mit Datum. Von mehreren Beträgen zählt der internationale;
 * Stufen nach Teilnehmerzahl (ohne Datum) werden zur Spanne. null, wenn keine Stufe mehr gilt.
 */
export function feeSummary(tiers: FeeTier[], tz: string, now: Date): string | null {
  const international = tiers.filter((t) => INTERNATIONAL.test(t.note ?? ''))
  const pool = international.length ? international : tiers
  if (pool.length > 1 && pool.every((t) => !t.until && BY_ENTRIES.test(t.note ?? ''))) {
    const sorted = [...pool].sort((a, b) => a.amount - b.amount)
    const low = new Intl.NumberFormat('de-DE').format(sorted[0].amount)
    return `${low}–${formatAmount(sorted[sorted.length - 1])}, steigt mit der Teilnehmerzahl`
  }
  const [current, ...later] = pool.filter((t) => !isExpired(t, tz, now)).sort((a, b) => tierEnd(a, tz) - tierEnd(b, tz))
  if (!current) return null
  const text = formatAmount(current) + (current.note ? ` (${current.note})` : '')
  const next = later.find((t) => tierEnd(t, tz) > tierEnd(current, tz))
  if (!current.until || !next) return text
  // Die nächste Stufe gilt ab dem Augenblick nach Fristende.
  const from = isDateOnly(current.until)
    ? addDays(current.until, 1)
    : dayIn(new Date(Date.parse(current.until) + 60_000).toISOString(), tz)
  return `${text} · ab ${germanDay(from)}: ${formatAmount(next)}`
}

/** Eine Zeile zur geschätzten Folgeausgabe; dass die aktuelle zu ist, sagt schon der Status-Chip. */
export function followUpText(next: Edition, now: Date): string {
  const head = `${next.year}: `
  const word = next.mode?.value === 'lottery' ? 'Bewerbung' : 'Anmeldung'
  const today = dayIn(now.toISOString(), HOME)
  const ahead = (when?: When) => when !== undefined && dayIn(when, HOME) > today
  const opens = next.opens?.value
  const closes = next.closes?.value
  const [when, preposition] = ahead(opens) ? [opens!, 'ab'] : ahead(closes) ? [closes!, 'bis'] : []
  return head + (when
    ? `${word} ca. ${preposition} ${shortDay(when)} (ca. ${countdown(when, now)})`
    : 'Termin noch nicht bekannt')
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

export function conflictText({ name, days, estimated }: { name: string; days: number; estimated?: boolean }) {
  const text = days === 0 ? `am selben Tag wie ${name}` : `nur ${days} ${days === 1 ? 'Tag' : 'Tage'} Abstand zu ${name}`
  return estimated ? `Voraussichtlich ${text}` : text[0].toUpperCase() + text.slice(1)
}
