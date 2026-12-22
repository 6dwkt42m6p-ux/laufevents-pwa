/**
 * Deklarative Regeln für offizielle Seiten mit Fristen im statischen HTML. Jedes Muster enthält das Jahr:
 * wechselt die Seite zur nächsten Ausgabe, trifft die Regel nicht mehr, statt falsch zuzuordnen.
 */
import { load } from 'cheerio'
import type { When, WhenField } from '../../shared/types'
import { isoDay, withTime } from './dates'

export interface OfficialRule {
  raceId: string; year: number; url: string; field: WhenField | 'raceDay'
  pattern: RegExp; read: (m: RegExpMatchArray) => When
}

const MONTHS = [
  'jan', 'feb', 'mar|mär', 'apr', 'may|mai', 'jun', 'jul', 'aug', 'sep', 'oct|okt', 'nov', 'dec|dez',
].map((m) => new RegExp(`^(${m})`, 'i'))

function day(year: string | number, month: string, date: string): string {
  const out = isoDay(Number(year), MONTHS.findIndex((re) => re.test(month)) + 1, Number(date))
  if (!out) throw new Error(`ungültiges Datum: ${date} ${month} ${year}`)
  return out
}

/** Treffer im sichtbaren Text der Seite, sonst null. */
export function applyRule(rule: OfficialRule, html: string): When | null {
  const bare = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
  const text = load(bare).text().replace(/\s+/g, ' ')
  const match = text.match(rule.pattern)
  if (!match) return null
  try { return rule.read(match) } catch { return null }
}

function rules(raceId: string, url: string, list: [OfficialRule['field'], RegExp, OfficialRule['read']][]): OfficialRule[] {
  return list.map(([field, pattern, read]) => ({ raceId, year: 2027, url, field, pattern, read }))
}

/** 'Month D, YYYY' */
const mdy = (i: number) => (m: RegExpMatchArray) => day(m[i + 2], m[i], m[i + 1])
/** 'D. Month YYYY' bzw. 'D Month YYYY' */
const dmy = (i: number) => (m: RegExpMatchArray) => day(m[i + 2], m[i + 1], m[i])

const BERLIN_WINDOW = /Registration period for the lottery: (\w+) (\d+), (2026) to (\w+) (\d+), (2026)/
const BERLIN_HM = /Registration for the lottery is open from (\w+) (\d+), (2026) to (\w+) (\d+), (2026)\. The results of the lottery will be announced by email on (\w+) (\d+), (2026)/
const PRAGUE = /The application period opens on (\d+) (\w+) (2026) and closes on (\d+) (\w+) (2026)/

const VAL = 'https://www.valenciaciudaddelrunning.com/en'
const VAL_BALLOT = /2027 Registration Dates.*?From December (\d+) \((\d+:\d+) AM\) to December (\d+) \((\d+:\d+) AM\) ?\. Ballot registration/
const madrid = (date: string, time: string) => withTime(date, time, 'Europe/Madrid') ?? date
const VAL_HALF = /Registration 2027 Scheduled.*?Nov (\d+) \((\d+:\d+) AM\) . Nov (\d+) \((\d+:\d+) AM\) Registration in the ballot/

export const officialRules: OfficialRule[] = [
  ...rules('valencia-marathon', `${VAL}/marathon/registration-info/`, [
    ['opens', VAL_BALLOT, (m) => madrid(day(2026, 'dec', m[1]), m[2])],
    ['closes', VAL_BALLOT, (m) => madrid(day(2026, 'dec', m[3]), m[4])],
    ['draw', /2027 Registration Dates.*?(\d+) January Conducting the draw/, (m) => day(2027, 'jan', m[1])],
    ['paymentDue', /2027 Registration Dates.*?to (\d+) January \((\d+:\d+) AM\) Registration of draw winners/,
      (m) => madrid(day(2027, 'jan', m[1]), m[2])],
  ]),
  ...rules('valencia-halbmarathon', `${VAL}/half/valencia-half-marathon-registration-info/`, [
    ['opens', VAL_HALF, (m) => madrid(day(2026, 'nov', m[1]), m[2])],
    ['closes', VAL_HALF, (m) => madrid(day(2026, 'nov', m[3]), m[4])],
  ]),
  ...rules('berlin-marathon', 'https://www.generali-berlin-marathon.com/en/registration/run', [
    ['opens', BERLIN_WINDOW, mdy(1)],
    ['closes', BERLIN_WINDOW, mdy(4)],
    ['draw', /Announcement of lottery results: (\w+) (\d+), (2026)/, mdy(1)],
  ]),
  ...rules('berlin-halbmarathon', 'https://www.generali-berliner-halbmarathon.de/en/registration/registration-information', [
    ['opens', BERLIN_HM, mdy(1)],
    ['closes', BERLIN_HM, mdy(4)],
    ['draw', BERLIN_HM, mdy(7)],
  ]),
  ...rules('hamburg-halbmarathon', 'https://www.halb-marathon.hamburg/teilnahmeinfos/', [
    ['opens', /Halbmarathon 2027 öffnet am (\d+)\. (\p{L}+) (2026)/u, dmy(1)],
    ['closes', /Anmeldeschluss ist der (\d+)\. (\p{L}+) (2027)/u, dmy(1)],
  ]),
  ...rules('prag-halbmarathon', 'https://www.runczech.com/en/ballot-rules-generali-prague-half-marathon-2027', [
    ['opens', PRAGUE, dmy(1)],
    ['closes', PRAGUE, dmy(4)],
  ]),
  ...rules('wien-marathon', 'https://www.vienna-marathon.com/?go=marathon', [
    ['closes', /für den Vienna City Marathon wurde am (\d+)\. (\p{L}+) (2026) geschlossen/u, dmy(1)],
  ]),
  ...rules('wien-halbmarathon', 'https://www.vienna-marathon.com/?go=halfmarathon', [
    ['closes', /für den Wiener Städtische Halbmarathon wurde am (\d+)\. (\p{L}+) (2026) geschlossen/u, dmy(1)],
  ]),
]
