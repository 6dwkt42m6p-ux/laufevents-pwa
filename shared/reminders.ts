import { addDays, dayIn, endOf, isDateOnly, zoned } from './time'
import type { Edition, EventsFile, Fact, Race, UserState, When } from './types'

export interface Reminder { key: string; raceId: string; editionId: string; title: string; body: string; at: string; until: string }

const HOME = 'Europe/Berlin'
const CATCH_UP_MS = 6 * 3_600_000

type Field = 'opens' | 'closes' | 'fees' | 'draw' | 'paymentDue'
type Offset = '7d' | '3d' | '1d' | '0d' | '15m'

const germanDay = (day: string) => day.split('-').reverse().join('.')
function describeWhen(when: When): string {
  if (isDateOnly(when)) return `${germanDay(when)} (Uhrzeit unbekannt)`
  const time = new Intl.DateTimeFormat('de-DE', { timeZone: HOME, hour: '2-digit', minute: '2-digit' }).format(new Date(when))
  return `${germanDay(dayIn(when, HOME))}, ${time} Uhr (deutsche Zeit)`
}

function sendAt(when: When, offset: Offset): Date {
  if (offset === '15m') return new Date(Date.parse(when) - 15 * 60_000)
  const day = dayIn(when, HOME)
  // '0d' bei opens gibt es nur ohne Uhrzeit: früh, damit man den Öffnungstag nicht verpasst.
  return zoned(addDays(day, -Number.parseInt(offset)), 9, HOME)
}

function forEdition(e: Edition, race: Race, user: UserState): Reminder[] {
  const out: Reminder[] = []
  const add = (field: Field, when: When, offset: Offset, title: string, body: string, at = sendAt(when, offset)) => {
    const event = endOf(when, race.tz).getTime()
    const until = Math.min(at.getTime() + CATCH_UP_MS, event)
    if (until <= at.getTime()) return
    out.push({
      key: `${e.id}|${field}|${offset}|${when}`, raceId: race.id, editionId: e.id,
      title: `${race.name}: ${title}`, body, at: at.toISOString(), until: new Date(until).toISOString(),
    })
  }
  const known = <T>(fact: Fact<T> | undefined) => (fact && fact.level !== 'estimated' ? fact.value : undefined)
  const status = user.status[e.id]

  if (!status && !e.soldOut?.value) {
    if (e.opens) {
      const when = e.opens.value
      if (e.opens.level === 'estimated') {
        add('opens', when, '7d', 'Anmeldung öffnet voraussichtlich in 7 Tagen',
          `Voraussichtlich ab ${germanDay(dayIn(when, HOME))}.`)
      } else {
        const body = `Öffnet am ${describeWhen(when)}.`
        add('opens', when, '7d', 'Anmeldung öffnet in 7 Tagen', body)
        add('opens', when, '1d', 'Anmeldung öffnet morgen', body)
        if (isDateOnly(when)) add('opens', when, '0d', 'Anmeldung öffnet heute', body, zoned(when, 7, HOME))
        else add('opens', when, '15m', 'Anmeldung öffnet in 15 Minuten', body)
      }
    }
    const closes = known(e.closes)
    if (closes) {
      add('closes', closes, '3d', 'Anmeldung endet in 3 Tagen', `Frist: ${describeWhen(closes)}.`)
      add('closes', closes, '1d', 'Anmeldung endet morgen', `Frist: ${describeWhen(closes)}.`)
    }
    for (const tier of known(e.fees) ?? []) {
      if (!tier.until) continue
      const body = `${tier.amount} ${tier.currency} gelten bis ${describeWhen(tier.until)}.`
      add('fees', tier.until, '3d', 'Preisstufe endet in 3 Tagen', body)
      add('fees', tier.until, '1d', 'Preisstufe endet morgen', body)
    }
  }

  if (status === 'applied') {
    const draw = known(e.draw)
    if (draw) {
      const body = `Auslosung: ${describeWhen(draw)}.`
      // Bis 9:00 schon gelost (Übersee): am Tag selbst käme die Meldung zu spät.
      const early = !isDateOnly(draw) && Date.parse(draw) <= sendAt(draw, '0d').getTime()
      if (early) add('draw', draw, '1d', 'Auslosung morgen früh', body)
      else add('draw', draw, '0d', 'Auslosung heute', body)
    }
  }
  if (status === 'applied' || status === 'accepted') {
    const payment = known(e.paymentDue)
    if (payment) {
      add('paymentDue', payment, '3d', 'Zahlungsfrist in 3 Tagen', `Zahlen bis ${describeWhen(payment)}.`)
      add('paymentDue', payment, '1d', 'Zahlungsfrist endet morgen', `Zahlen bis ${describeWhen(payment)}.`)
    }
  }
  return out
}

/** Alle Reminder-Kandidaten der Favoriten, nach Sendezeit sortiert; Fälligkeit prüft due(). */
export function reminders(file: EventsFile, user: UserState): Reminder[] {
  const races = new Map(file.races.map((r) => [r.id, r]))
  const byKey = new Map<string, Reminder>()
  for (const e of file.editions) {
    const race = races.get(e.raceId)
    if (!race || !user.favorites.includes(race.id)) continue
    for (const r of forEdition(e, race, user)) byKey.set(r.key, r)
  }
  return [...byKey.values()].sort((a, b) => a.at.localeCompare(b.at))
}

export function due(all: Reminder[], sent: Record<string, string>, now: Date): Reminder[] {
  const t = now.getTime()
  return all.filter((r) => Date.parse(r.at) <= t && t < Date.parse(r.until) && !Object.hasOwn(sent, r.key))
}
