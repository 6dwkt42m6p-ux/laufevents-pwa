import { describe, expect, it } from 'vitest'
import { clean, distance, fillGaps, fromPoints, parseGpx, resample } from '../../collector/profile'

describe('Höhenprofil', () => {
  it('liest Punkte mit und ohne Höhe und überspringt Unlesbares', () => {
    const xml = '<trkpt lat="1" lon="2"><ele>30.5</ele></trkpt><trkpt lon="4" lat="3"/><trkpt lat="x" lon="1"></trkpt>'
    expect(parseGpx(xml)).toEqual([[1, 2, 30.5], [3, 4]])
  })

  it('misst einen Breitengrad als Umfang / 360', () => {
    expect(distance([0, 0], [1, 0])).toBeCloseTo((Math.PI * 12_742_000) / 360, 3)
  })

  it('verteilt Punkte gleichmäßig, auch bei ungleichen Abständen im Track', () => {
    const points = resample([[0, 0, 0], [0.01, 0, 10], [0.04, 0, 40]], 4)
    expect(points).toHaveLength(5)
    points.forEach(([lat, , height], i) => {
      expect(lat).toBeCloseTo(0.01 * i, 9)
      expect(height).toBeCloseTo(10 * i, 6)
    })
  })

  it('schließt Lücken und meldet ein Profil ganz ohne Höhen', () => {
    expect(fillGaps([null, 4, null, null, 10, null])).toEqual([4, 4, 6, 8, 10, 10])
    expect(() => fillGaps([null, null])).toThrow('keine Höhen')
  })

  it('entfernt Ausreißer, behält aber einen langen Anstieg', () => {
    expect(clean([5, 5, 5, 40, 5, 5, 5], 2)).toEqual([5, 5, 5, 5, 5, 5, 5])
    const climb = Array.from({ length: 12 }, (_, i) => i * 3)
    clean(climb, 2).forEach((h, i) => expect(h).toBeCloseTo(climb[i], 9))
  })

  it('verbindet offizielle Stützpunkte geradlinig', () => {
    expect(fromPoints([[0, 10], [5, 20], [10, 0]], 4)).toEqual([10, 15, 20, 10, 0])
  })
})
