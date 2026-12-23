/**
 * Schreibt die Höhenprofile nach src/data/profiles.json: `npm run profile` (alle) oder `npm run profile -- <Lauf-ID> …`.
 * Von Hand starten, wenn eine Strecke neu ist; läuft nicht im täglichen Sammler.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { clean, fillGaps, fromPoints, parseGpx, resample, type Point } from './profile'

const OUT = new URL('../src/data/profiles.json', import.meta.url)
const HEADERS = { 'user-agent': 'laufevents-pwa' }
const GO_AND_RACE = 'https://www.goandrace.com/'

type Heights = 'eudem25m' | 'ned10m' | 'mapzen' | 'gsi' | 'gpx'
interface Track { year: number; gpx: string; page: string; heights: Heights }
interface Profile { year: number; source: string; basis: 'model' | 'track' | 'official'; heights: number[] }

const goAndRace = (year: number, gpx: string, page: string, heights: Heights = 'eudem25m'): Track =>
  ({ year, gpx: `${GO_AND_RACE}gpx/${gpx}-track.gpx`, page: `${GO_AND_RACE}en/map/${page}.php`, heights })
const HAMBURG = 'https://haspa-marathon-hamburg.de/'
const WIEN = 'https://www.vienna-marathon.com/'

// `gpx` als Höhenquelle nur, wo große Brücken im Geländemodell auf Wasserhöhe fallen.
const TRACKS: Record<string, Track> = {
  'berlin-marathon': goAndRace(2026, '2026/09/27/bmw-berlin-marathon-2026-berlin-2026', '2026/09/bmw-berlin-marathon-2026-course-map-1'),
  'hamburg-marathon': { year: 2026, gpx: `${HAMBURG}download/strecke/HMH26_Marathon.gpx`, page: `${HAMBURG}strecke/`, heights: 'eudem25m' },
  'koeln-marathon': goAndRace(2025, '2025/10/05/generali-k-ln-marathon-2025-k-ln-2025', '2025/generali-koln-marathon-2025-course-map-1'),
  'koeln-halbmarathon': goAndRace(2023, '2023/10/01/generali-k-ln-marathon-2023-k-ln-2023', '2023/generali-koln-marathon-2023-course-map-2'),
  'frankfurt-marathon': goAndRace(2024, '2024/10/27/mainova-frankfurt-marathon-2024-frankfurt-2024', '2024/mainova-frankfurt-marathon-2024-course-map-1'),
  'muenchen-marathon': goAndRace(2025, '2025/10/12/marathon-m-nchen-2025-m-nchen-2025', '2025/marathon-munchen-2025-course-map-1'),
  'wien-marathon': {
    year: 2026, gpx: `${WIEN}var/upload/public/2026/ViennaCityMarathon-PoweradeRelayMarathon.gpx`, page: `${WIEN}?go=course`, heights: 'eudem25m',
  },
  'wien-halbmarathon': {
    year: 2026, gpx: `${WIEN}var/upload/public/2026/WienerStaedtischeHalbmarathon.gpx`, page: `${WIEN}?go=course`, heights: 'eudem25m',
  },
  'amsterdam-marathon': goAndRace(2026, '2026/10/18/tcs-amsterdam-marathon-2026-amsterdam-2026', '2026/10/tcs-amsterdam-marathon-2026-course-map-1'),
  'amsterdam-halbmarathon': goAndRace(2021, '2021/10/17/tcs-amsterdam-marathon-2021-amsterdam-2021', '2021/tcs-amsterdam-marathon-2021-course-map-2'),
  'kopenhagen-marathon': goAndRace(2024, '2024/05/05/copenhagen-marathon-copenhagen-2024', '2024/copenhagen-marathon-2024-copenhagen-course-map-1'),
  'kopenhagen-halbmarathon': goAndRace(2024, '2024/09/15/copenhagen-half-marathon-copenhagen-2024', '2024/copenhagen-half-marathon-2024-copenhagen-course-map-1'),
  'prag-halbmarathon': goAndRace(2025, '2025/04/05/generali-prague-half-marathon-2025-prague-2025', '2025/generali-prague-half-marathon-2025-course-map-1', 'gpx'),
  'valencia-marathon': goAndRace(2025, '2025/12/07/valencia-marathon-2025-valencia-2025', '2025/valencia-marathon-2025-valencia-course-map-1'),
  'valencia-halbmarathon': goAndRace(2023, '2023/10/22/valencia-half-marathon-2023-valencia-2023', '2023/valencia-half-marathon-2023-valencia-course-map-1'),
  'paris-marathon': goAndRace(2026, '2026/04/12/marathon-de-paris-2026-paris-2026', '2026/marathon-de-paris-2026-course-map-1'),
  'cardiff-halbmarathon': goAndRace(2025, '2025/10/05/oysho-cardiff-half-marathon-2025-cardiff-2025', '2025/oysho-cardiff-half-marathon-2025-course-map-1'),
  'london-marathon': goAndRace(2026, '2026/04/26/tcs-london-marathon-2026-london-2026', '2026/04/tcs-london-marathon-2026-course-map-1'),
  'newyork-marathon': goAndRace(2025, '2025/11/02/tcs-new-york-city-marathon-2025-new-york-2025', '2025/tcs-new-york-city-marathon-2025-course-map-1', 'gpx'),
  'chicago-marathon': goAndRace(2026, '2026/10/11/bank-of-america-chicago-marathon-2026-chicago-2026', '2026/10/bank-of-america-chicago-marathon-2026-course-map-1', 'ned10m'),
  'boston-marathon': goAndRace(2026, '2026/04/20/boston-marathon-2026-boston-2026', '2026/boston-marathon-2026-boston-course-map-1', 'ned10m'),
  'tokio-marathon': goAndRace(2025, '2025/03/02/tokyo-marathon-2025-tokyo-2025', '2025/tokyo-marathon-2025-tokyo-course-map-1', 'gsi'),
  'sydney-marathon': goAndRace(2026, '2026/08/30/tcs-sydney-marathon-2026-sydney-2026', '2026/08/tcs-sydney-marathon-2026-course-map-1', 'gpx'),
  'kapstadt-marathon': goAndRace(2025, '2025/10/19/sanlam-cape-town-marathon-2025-cape-town-2025', '2025/sanlam-cape-town-marathon-2025-course-map-1', 'mapzen'),
}

/** Vom Veranstalter genannte Höhen; genauer als jedes Geländemodell. */
const OFFICIAL: Record<string, { year: number; source: string; points: [number, number][] }> = {
  'berlin-halbmarathon': {
    year: 2026, source: 'https://www.generali-berliner-halbmarathon.de/en/your-race/course/description-elevation-profile',
    points: [[0, 33.6], [2.9, 36.6], [3.1, 33], [6, 36.5], [12, 37.1], [15, 33.8], [17.5, 37.3], [21.0975, 34.4]],
  },
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function get(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, { ...init, headers: { ...HEADERS, ...init?.headers }, signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  return response
}

async function modelHeights(points: Point[], dataset: string): Promise<(number | null)[]> {
  const out: (number | null)[] = []
  for (let i = 0; i < points.length; i += 100) {
    const locations = points.slice(i, i + 100).map(([lat, lon]) => `${lat.toFixed(6)},${lon.toFixed(6)}`).join('|')
    const response = await get(`https://api.opentopodata.org/v1/${dataset}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ locations }),
    })
    const { results } = await response.json() as { results: { elevation: number | null }[] }
    out.push(...results.map((r) => r.elevation))
    await wait(1100) // Der Dienst erlaubt eine Anfrage je Sekunde.
  }
  return out
}

/** Japans Laser-Geländemodell; das weltweite Modell bildet in Tokio die Hochhäuser ab. */
async function japanHeights(points: Point[]): Promise<(number | null)[]> {
  const out: (number | null)[] = []
  for (let i = 0; i < points.length; i += 4) {
    out.push(...await Promise.all(points.slice(i, i + 4).map(async ([lat, lon]) => {
      const url = `https://cyberjapandata2.gsi.go.jp/general/dem/scripts/getelevation.php?lon=${lon.toFixed(6)}&lat=${lat.toFixed(6)}&outtype=JSON`
      const { elevation } = await (await get(url)).json() as { elevation: number | string }
      return typeof elevation === 'number' ? elevation : null
    })))
  }
  return out
}

async function build(id: string): Promise<Profile> {
  const intervals = id.endsWith('-halbmarathon') ? 84 : 168 // rund alle 250 m
  const official = OFFICIAL[id]
  if (official) return { year: official.year, source: official.source, basis: 'official', heights: fromPoints(official.points, intervals) }
  const { year, gpx, page, heights } = TRACKS[id]
  const points = resample(parseGpx(await (await get(gpx)).text()), intervals)
  const raw = heights === 'gpx' ? points.map((p) => p[2] ?? null)
    : heights === 'gsi' ? await japanHeights(points)
    : await modelHeights(points, heights)
  // EU-DEM löst nur 25 m auf und braucht in Städten den breiteren Filter.
  const radius = heights === 'eudem25m' || heights === 'mapzen' ? 2 : 1
  return { year, source: page, basis: heights === 'gpx' ? 'track' : 'model', heights: clean(fillGaps(raw), radius) }
}

const all = [...Object.keys(OFFICIAL), ...Object.keys(TRACKS)]
const wanted = process.argv.slice(2)
const unknown = wanted.filter((id) => !all.includes(id))
if (unknown.length) throw new Error(`Unbekannt: ${unknown.join(', ')}`)

const profiles = JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, Profile>
for (const id of wanted.length ? wanted : all) {
  try {
    const profile = await build(id)
    profiles[id] = { ...profile, heights: profile.heights.map((h) => Math.round(h * 10) / 10) }
    console.log(id, `${Math.min(...profiles[id].heights)}–${Math.max(...profiles[id].heights)} m`)
  } catch (error) {
    // Das bisherige Profil bleibt stehen.
    console.error(`FEHLER ${id}:`, error)
    process.exitCode = 1
  }
}
const lines = Object.keys(profiles).sort().map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(profiles[id])}`)
writeFileSync(OUT, `{\n${lines.join(',\n')}\n}\n`)
