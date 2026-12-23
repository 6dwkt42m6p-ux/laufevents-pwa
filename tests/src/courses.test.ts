import { describe, expect, it } from 'vitest'
import { COURSES, courseProfile, kilometres } from '../../src/data/courses'
import profiles from '../../src/data/profiles.json'
import { heightAxis, kmTicks, linePath } from '../../src/lib/elevation'
import { safeUrl } from '../../src/lib/format'
import real from '../../public/data/events.json'

const ids = real.races.map((r) => r.id).sort()

describe('Streckendaten', () => {
  it('beschreiben genau die Läufe des Katalogs', () => {
    expect(Object.keys(COURSES).sort()).toEqual(ids)
    for (const id of Object.keys(profiles)) expect(ids).toContain(id)
  })
  it.each(ids)('%s: Text, Quellen und Profil sind vollständig', (id) => {
    const course = COURSES[id]
    const race = real.races.find((r) => r.id === id)!
    expect(course.points.length).toBeGreaterThan(0)
    expect(course.sources.length).toBeGreaterThan(0)
    for (const { url } of course.sources) expect(safeUrl(url)).toBe(url)
    const profile = courseProfile(id)
    if (!profile) return expect(course.marks).toBeUndefined()
    expect(profile.heights).toHaveLength(race.distance === 'HM' ? 85 : 169)
    expect(profile.heights.every(Number.isFinite)).toBe(true)
    expect(safeUrl(profile.source)).toBe(profile.source)
    for (const { km } of course.marks ?? []) expect(km).toBeLessThan(kilometres(race.distance as 'HM' | 'M'))
  })
})

describe('Höhenachse', () => {
  it('spannt bei flachen Kursen mindestens 60 m auf', () => {
    expect(heightAxis([33, 37])).toEqual({ low: 20, high: 80, ticks: [20, 40, 60, 80] })
    expect(heightAxis([3, 141])).toEqual({ low: 0, high: 150, ticks: [0, 50, 100, 150] })
    expect(heightAxis([-2, 6]).low).toBe(-20)
  })
  it('schließt alle Höhen ein', () => {
    for (const { heights } of Object.values(profiles)) {
      const { low, high } = heightAxis(heights)
      expect(low).toBeLessThanOrEqual(Math.min(...heights))
      expect(high).toBeGreaterThanOrEqual(Math.max(...heights))
    }
  })
  it('zeigt das Ziel, ohne die letzte runde Marke zu überdecken', () => {
    expect(kmTicks(42.195)).toEqual([0, 10, 20, 30, 42.195])
    expect(kmTicks(21.0975)).toEqual([0, 5, 10, 15, 21.0975])
  })
  it('zeichnet von links nach rechts über die volle Breite', () => {
    expect(linePath([20, 80], 300, 60)).toBe('M0.0 45.0L300.0 0.0')
  })
})
