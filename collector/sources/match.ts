/** Zuordnung eines Laufnamens aus einer Übersicht zum Katalog: Stadt (Aliasliste) plus Distanz, nie Teilstrings. */
import type { Distance, Edition, Race } from '../../shared/types'

export interface Found {
  raceId: string | null; name: string; url: string; raceDay: string; distance: Distance
  /** Übersichtsseite, von der die Fakten stammen. */
  source: string
  patch: Partial<Pick<Edition, 'mode' | 'opens' | 'closes' | 'draw' | 'soldOut' | 'fees'>>
}

const ALIASES: Record<string, string[]> = {
  Berlin: ['berlin', 'berliner'], Hamburg: ['hamburg'], 'Köln': ['köln', 'cologne'], Frankfurt: ['frankfurt'],
  'München': ['münchen', 'munich'], Wien: ['wien', 'vienna', 'vienna city'], Amsterdam: ['amsterdam'],
  Kopenhagen: ['kopenhagen', 'copenhagen'], Prag: ['prag', 'prague'], Valencia: ['valencia'], Paris: ['paris', 'de paris'],
  Lissabon: ['lissabon', 'lisbon'], Cardiff: ['cardiff'], London: ['london'], 'New York': ['new york', 'new york city'],
  Chicago: ['chicago'], Boston: ['boston'], Tokio: ['tokio', 'tokyo'], Sydney: ['sydney'], Kapstadt: ['kapstadt', 'cape town'],
}
const SPONSORS = /\b(tcs|sanlam|generali|bmw|mainova|haspa|asics|edp|bank of america)\b/g
const HALF = /\b(halbmarathon|half marathon)\b/

export const distanceOf = (name: string): Distance =>
  HALF.test(name.toLowerCase().replace(/-/g, ' ')) ? 'HM' : 'M'

export function matchRace(name: string, races: Race[], country?: string): string | null {
  const distance = distanceOf(name)
  const city = name.toLowerCase().replace(/-/g, ' ').replace(HALF, ' ').replace(/\bmarathon\b/, ' ')
    .replace(SPONSORS, ' ').replace(/\s+/g, ' ').trim()
  const race = races.find((r) => r.distance === distance && (!country || r.country === country) && ALIASES[r.city]?.includes(city))
  return race?.id ?? null
}
