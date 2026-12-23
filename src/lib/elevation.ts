/**
 * Höhenachse mit mindestens 60 m Spanne. So sieht ein flacher Kurs auch flach aus, und Läufe bleiben vergleichbar;
 * eine eng angepasste Achse würde aus 5 m Unterschied ein Gebirge machen.
 */
export function heightAxis(heights: number[]): { low: number; high: number; ticks: number[] } {
  const min = Math.min(...heights)
  const max = Math.max(...heights)
  const step = max - min > 90 ? 50 : 20
  const low = Math.floor((min - 2) / step) * step
  const high = Math.max(low + 60, Math.ceil(max / step) * step)
  const ticks = Array.from({ length: Math.floor((high - low) / step) + 1 }, (_, i) => low + i * step)
  return { low, high, ticks }
}

/** Kilometermarken; das Ziel steht immer da, die letzte runde Marke nur mit genug Abstand. */
export function kmTicks(length: number): number[] {
  const step = length > 30 ? 10 : 5
  const round = Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step)
  return [...round.filter((km) => length - km >= step * 0.3), length]
}

/** SVG-Pfad der Linie in einem Feld der Größe `width` × `height`. */
export function linePath(heights: number[], width: number, height: number): string {
  const { low, high } = heightAxis(heights)
  return heights.map((h, i) => {
    const x = (i / (heights.length - 1)) * width
    const y = height - ((h - low) / (high - low)) * height
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join('')
}
