/** Marathon-Kalender von Rundida: liest den eingebetteten Datenblock `#entry-data` (enthält auch vergangene Fenster). */
import { load } from 'cheerio'
import type { Fact, Mode, Race } from '../../shared/types'
import { toWhen, validDay, withTime } from './dates'
import { distanceOf, matchRace, type Found } from './match'

export const RUNDIDA_URL = 'https://rundida.com/marathon/entry-calendar/'

const MODES: Record<string, Mode> = { open: 'first-come', lottery: 'lottery', qualifier: 'qualification' }
/** Nur europäische Fremdläufe werden zu Vorschlägen. */
const EUROPE = new Set('AD AT BA BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MC ME MK MT NL NO PL PT RO RS SE SI SK TR AL'.split(' '))

type Entry = Partial<Record<
  'name' | 'country' | 'date' | 'zone' | 'method' | 'state' | 'url' | 'opens' | 'opensAt' | 'opensTime' | 'closes' | 'closesTime' | 'draw', string
>>

function validZone(zone: string | undefined): zone is string {
  if (!zone) return false
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return true } catch { return false }
}

function moment(day: string | undefined, time: string | undefined, zone: string): string | undefined {
  const when = toWhen(day, zone)
  return when && time && validDay(when) ? withTime(when, time, zone) ?? when : when
}

export function parseRundida(html: string, races: Race[], checkedAt: string): Found[] {
  const block = load(html)('script#entry-data').first().text()
  if (!block) throw new Error('rundida: Datenblock fehlt, Seitenstruktur verändert?')
  const entries = (JSON.parse(block) as { races?: Entry[] }).races
  const found: Found[] = []
  for (const r of Array.isArray(entries) ? entries : []) {
    const { name, country, date, zone } = r
    if (typeof name !== 'string' || !validDay(date) || !validZone(zone)) continue
    const raceId = matchRace(name, races, country)
    if (!raceId && !EUROPE.has(country ?? '')) continue

    const fact = <T>(value: T): Fact<T> => ({ value, source: RUNDIDA_URL, level: 'third-party', checkedAt })
    const patch: Found['patch'] = {}
    const mode = MODES[r.method ?? '']
    if (mode) patch.mode = fact(mode)
    const opens = toWhen(r.opensAt, zone) ?? moment(r.opens, r.opensTime, zone)
    const closes = moment(r.closes, r.closesTime, zone)
    const draw = toWhen(r.draw, zone)
    if (opens) patch.opens = fact(opens)
    if (closes) patch.closes = fact(closes)
    if (draw && mode === 'lottery') patch.draw = fact(draw)
    if (r.state === 'sold-out') patch.soldOut = fact(true)

    const url = r.url?.startsWith('https://') ? r.url : RUNDIDA_URL
    found.push({ raceId, name, url, raceDay: date, distance: distanceOf(name), source: RUNDIDA_URL, patch })
  }
  if (!found.length) throw new Error('rundida: keine Einträge, Seitenstruktur verändert?')
  return found
}
