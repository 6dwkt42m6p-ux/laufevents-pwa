/** Höhenprofil aus einem GPX-Track: reine Rechnung, Abruf und Schreiben stehen in course-profile.ts. */
export type Point = [lat: number, lon: number, height?: number]

const RAD = Math.PI / 180
/** Entfernung in Metern (Haversine). */
export function distance([aLat, aLon]: Point, [bLat, bLon]: Point): number {
  const h = Math.sin(((bLat - aLat) * RAD) / 2) ** 2 +
    Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.sin(((bLon - aLon) * RAD) / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(h))
}

export function parseGpx(xml: string): Point[] {
  return [...xml.matchAll(/<(trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/\1>)/g)].flatMap(([, , attrs, body = '']) => {
    const lat = parseFloat(/\blat="([^"]+)"/.exec(attrs)?.[1] ?? '')
    const lon = parseFloat(/\blon="([^"]+)"/.exec(attrs)?.[1] ?? '')
    const height = parseFloat(/<ele>([^<]+)/.exec(body)?.[1] ?? '')
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return []
    return [(Number.isFinite(height) ? [lat, lon, height] : [lat, lon]) as Point]
  })
}

const between = (a: number, b: number, t: number) => a + (b - a) * t

/** `intervals + 1` Punkte in gleichem Abstand entlang des Tracks; seine Länge gilt dabei als volle Renndistanz. */
export function resample(track: Point[], intervals: number): Point[] {
  const at = [0]
  for (let i = 1; i < track.length; i++) at.push(at[i - 1] + distance(track[i - 1], track[i]))
  const total = at[at.length - 1]
  let i = 1
  return Array.from({ length: intervals + 1 }, (_, n) => {
    const target = (total * n) / intervals
    while (i < track.length - 1 && at[i] < target) i++
    const span = at[i] - at[i - 1]
    const t = span ? Math.min(1, (target - at[i - 1]) / span) : 0
    const [a, b] = [track[i - 1], track[i]]
    const point: Point = [between(a[0], b[0], t), between(a[1], b[1], t)]
    if (a[2] !== undefined && b[2] !== undefined) point.push(between(a[2], b[2], t))
    return point
  })
}

/** Lücken des Geländemodells (z. B. über Wasser) geradlinig schließen, am Rand mit dem nächsten Wert. */
export function fillGaps(values: (number | null)[]): number[] {
  const known = values.flatMap((v, i) => (v === null ? [] : [i]))
  if (!known.length) throw new Error('keine Höhen')
  return values.map((v, i) => {
    if (v !== null) return v
    const before = known.findLast((k) => k < i)
    const after = known.find((k) => k > i)
    if (before === undefined) return values[after!]!
    if (after === undefined) return values[before]!
    return between(values[before]!, values[after]!, (i - before) / (after - before))
  })
}

/**
 * Median über `radius` Nachbarn je Seite, danach zweimal 1-2-1 gemittelt. Der Median entfernt einzelne Ausreißer
 * (Gebäude, Brücken auf Wasserhöhe), lässt lange Anstiege aber stehen; bloßes Mitteln würde Ausreißer nur verschmieren.
 */
export function clean(values: number[], radius: number): number[] {
  const median = values.map((_, i) => {
    const r = Math.min(radius, i, values.length - 1 - i)
    return values.slice(i - r, i + r + 1).sort((a, b) => a - b)[r]
  })
  const smooth = (list: number[]) => list.map((v, i) =>
    i === 0 || i === list.length - 1 ? v : (list[i - 1] + 2 * v + list[i + 1]) / 4)
  return smooth(smooth(median))
}

/** Gleichabständige Höhen aus wenigen Stützpunkten `[km, Höhe]`, geradlinig verbunden. */
export function fromPoints(points: [km: number, height: number][], intervals: number): number[] {
  const length = points[points.length - 1][0]
  return Array.from({ length: intervals + 1 }, (_, n) => {
    const km = (length * n) / intervals
    const i = Math.max(1, points.findIndex(([at]) => at >= km - 1e-9))
    const [[a, from], [b, to]] = [points[i - 1], points[i]]
    return between(from, to, (km - a) / (b - a))
  })
}
