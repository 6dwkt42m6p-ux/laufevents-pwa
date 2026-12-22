/** Lotterie-Kalender von laufmix (`lm-lotto__zeile`): nur einzelne Fakten, immer mit Quellenlink. */
import { load } from 'cheerio'
import type { Fact, FeeTier, Level, Mode, Race } from '../../shared/types'
import { isoDay } from './dates'
import { distanceOf, matchRace, type Found } from './match'

export const LAUFMIX_URL = 'https://www.laufmix.de/lotterie-kalender/'

const MODES: [RegExp, Mode][] = [[/Lotterie/, 'lottery'], [/Wer zuerst kommt/, 'first-come'], [/Qualifikation/, 'qualification']]
const CURRENCIES: Record<string, string> = { '€': 'EUR', 'US$': 'USD', 'AU$': 'AUD', '£': 'GBP', DKK: 'DKK', SEK: 'SEK' }
const DMY = String.raw`(\d{1,2})\.(\d{1,2})\.(\d{4})`

/** „03.02. – 24.02.2027“, „ab …“, „bis …“; das fehlende erste Jahr folgt aus dem Ende. */
function parseWindow(text: string): { opens?: string; closes?: string } {
  const range = new RegExp(String.raw`(\d{1,2})\.(\d{1,2})\.(\d{4})?\s*[–-]\s*${DMY}`).exec(text)
  if (range) {
    const [, d1, m1, y1, d2, m2, y2] = range
    const wraps = Number(m1) * 100 + Number(d1) > Number(m2) * 100 + Number(d2)
    return { opens: isoDay(y1 ? +y1 : +y2 - (wraps ? 1 : 0), +m1, +d1), closes: isoDay(+y2, +m2, +d2) }
  }
  const open = new RegExp(String.raw`\b(ab|bis)\s+${DMY}`).exec(text)
  if (!open) return {}
  const day = isoDay(+open[4], +open[3], +open[2])
  return open[1] === 'ab' ? { opens: day } : { closes: day }
}

/** Nur eindeutige Preise: keine Spannen, Staffeln oder Vorjahrespreise („Stand 2026“). */
function parseFee(details: string): FeeTier | undefined {
  const m = /Startgeld: (\d{1,3}(?:\.\d{3})+|\d+) (€|US\$|AU\$|£|DKK|SEK)(?![\d,])(.{0,30})/.exec(details)
  if (!m || /^\s*\(Stand/.test(m[3])) return undefined
  const note = /^\s*\(international\)/.test(m[3]) ? 'international' : /^\s*zzgl/.test(m[3]) ? 'zzgl. Gebühr' : undefined
  return { amount: Number(m[1].replace(/\./g, '')), currency: CURRENCIES[m[2]], ...(note && { note }) }
}

export function parseLaufmix(html: string, races: Race[], checkedAt: string): Found[] {
  const $ = load(html)
  const found: Found[] = []
  $('tr.lm-lotto__zeile').each((_, el) => {
    const row = $(el)
    const clean = (selector: string) => row.find(selector).first().text().replace(/\s+/g, ' ').trim()
    const name = clean('.lm-lotto__name')
    const info = clean('.lm-lotto__zusatz')
    const day = new RegExp(`Lauf ${DMY}`).exec(info)
    const raceDay = day && isoDay(+day[3], +day[2], +day[1])
    if (!name || !raceDay) return

    const fact = <T>(value: T, cell = ''): Fact<T> => {
      const level: Level = /\bca\./.test(cell) ? 'estimated' : 'third-party'
      return { value, source: LAUFMIX_URL, level, checkedAt }
    }
    const patch: Found['patch'] = {}
    const mode = MODES.find(([re]) => re.test(info))?.[1]
    if (mode) patch.mode = fact(mode)

    const windowText = clean('td.lm-lotto__wert:not(.lm-lotto__wert--ergebnis)')
    const { opens, closes } = parseWindow(windowText)
    if (opens) patch.opens = fact(opens, windowText)
    if (closes) patch.closes = fact(closes, windowText)

    const drawText = clean('td.lm-lotto__wert--ergebnis')
    const draw = new RegExp(DMY).exec(drawText)
    const drawDay = draw && isoDay(+draw[3], +draw[2], +draw[1])
    // Bei Qualifikation steht dort die Bekanntgabe der Grenze, keine Auslosung.
    if (drawDay && mode === 'lottery') patch.draw = fact(drawDay, drawText)

    // Nur Gruppe und Statusspalte: im Detailtext kann der Nachbarwettbewerb ausverkauft sein.
    const group = row.closest('tbody').find('tr.lm-lotto__kopf').text()
    if (clean('.lm-lotto__wann') === 'Ausverkauft' || /Ausverkauft/.test(group)) patch.soldOut = fact(true)

    const fee = parseFee(clean('details p'))
    if (fee) patch.fees = fact([fee])

    const href = row.find('a.lm-lotto__name').attr('href')
    found.push({
      raceId: matchRace(name, races), name, url: href?.startsWith('https://') ? href : LAUFMIX_URL,
      raceDay, distance: distanceOf(name), source: LAUFMIX_URL, patch,
    })
  })
  if (!found.length) throw new Error('laufmix: keine Einträge, Seitenstruktur verändert?')
  return found
}
