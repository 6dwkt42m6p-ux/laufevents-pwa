import { describe, expect, test } from 'vitest'
import { conflicts, estimateNext, nextMoment, phase } from '../../shared/status'
import type { Edition, Fact, Race } from '../../shared/types'

const fact = <T>(value: T): Fact<T> => ({ value, source: 'https://example.org', level: 'official', checkedAt: '2026-01-01T00:00:00Z' })
const race: Race = {
  id: 'test-m', name: 'Testmarathon', city: 'Teststadt', country: 'DE', tz: 'Europe/Berlin', distance: 'M',
  url: 'https://example.org', alternatives: [], checklist: [],
}
const edition = (over: Partial<Edition> = {}): Edition => ({ id: 'test-m-2027', raceId: 'test-m', year: 2027, ...over })
const at = (iso: string) => new Date(iso)

const window = { opens: fact('2027-02-01'), closes: fact('2027-02-24') }
const lottery = edition({ ...window, mode: fact('lottery' as const), draw: fact('2027-03-10'), raceDay: fact('2027-09-26') })

describe('phase', () => {
  test('ausverkauft schlägt ein offenes Fenster', () => {
    expect(phase(edition({ ...window, soldOut: fact(true) }), race, at('2027-02-10T12:00:00Z'))).toBe('sold-out')
    expect(phase(edition({ ...window, soldOut: fact(false) }), race, at('2027-02-10T12:00:00Z'))).toBe('open')
  })
  test('Fenster: davor upcoming, bis zum Ende von closes offen', () => {
    expect(phase(lottery, race, at('2027-01-31T22:59:00Z'))).toBe('upcoming')
    expect(phase(lottery, race, at('2027-01-31T23:00:00Z'))).toBe('open')
    expect(phase(lottery, race, at('2027-02-24T22:59:00Z'))).toBe('open')
  })
  test('Lotterie: nach closes bis Ende von draw drawing, danach closed', () => {
    expect(phase(lottery, race, at('2027-02-24T23:00:00Z'))).toBe('drawing')
    expect(phase(lottery, race, at('2027-03-10T22:59:00Z'))).toBe('drawing')
    expect(phase(lottery, race, at('2027-03-10T23:00:00Z'))).toBe('closed')
  })
  test('ohne Lotterie oder ohne draw nach closes: closed', () => {
    expect(phase(edition(window), race, at('2027-03-01T00:00:00Z'))).toBe('closed')
    expect(phase(edition({ ...window, mode: fact('lottery' as const) }), race, at('2027-03-01T00:00:00Z'))).toBe('closed')
  })
  test('ab Lauftag closed', () => {
    const e = edition({ opens: fact('2027-02-01'), mode: fact('first-come' as const), raceDay: fact('2027-09-26') })
    expect(phase(e, race, at('2027-09-25T21:59:00Z'))).toBe('open')
    expect(phase(e, race, at('2027-09-25T22:00:00Z'))).toBe('closed')
  })
  test('first-come ohne closes bleibt nach opens offen', () => {
    const e = edition({ opens: fact('2027-02-01'), mode: fact('first-come' as const) })
    expect(phase(e, race, at('2027-06-01T00:00:00Z'))).toBe('open')
  })
  test('ohne closes: offen, außer die Auslosung ist schon vorbei', () => {
    expect(phase(edition({ opens: fact('2027-02-01') }), race, at('2027-03-01T00:00:00Z'))).toBe('open')
    const drawn = edition({ opens: fact('2027-02-01'), mode: fact('lottery' as const), draw: fact('2027-03-10') })
    expect(phase(drawn, race, at('2027-04-01T00:00:00Z'))).toBe('closed')
  })
  test('ohne opens und closes unknown', () => {
    expect(phase(edition(), race, at('2027-02-10T00:00:00Z'))).toBe('unknown')
  })
  test('nur closes in der Zukunft: offen', () => {
    expect(phase(edition({ closes: fact('2027-02-24') }), race, at('2027-02-10T00:00:00Z'))).toBe('open')
  })
  test('geschätztes Fenster: nie open oder drawing, davor upcoming, danach unknown', () => {
    const est = <T>(value: T): Fact<T> => ({ ...fact(value), level: 'estimated' })
    const e = edition({
      mode: est('lottery' as const), opens: est('2027-02-01'), closes: est('2027-02-24'), draw: est('2027-03-10'),
      raceDay: est('2027-09-26'),
    })
    expect(phase(e, race, at('2027-01-15T00:00:00Z'))).toBe('upcoming')
    for (const now of ['2027-02-10', '2027-03-01', '2027-04-01']) {
      expect(phase(e, race, at(`${now}T00:00:00Z`))).toBe('unknown')
    }
    expect(phase(edition({ closes: est('2027-02-24') }), race, at('2027-02-10T00:00:00Z'))).toBe('unknown')
    expect(phase(edition({ opens: est('2027-02-01') }), race, at('2027-02-10T00:00:00Z'))).toBe('unknown')
    const mixed = edition({ opens: fact('2027-02-01'), closes: est('2027-02-24') })
    expect(phase(mixed, race, at('2027-02-10T00:00:00Z'))).toBe('unknown')
  })
  test('Zeitzone des Laufs zählt', () => {
    const ny = { ...race, tz: 'America/New_York' }
    expect(phase(edition({ closes: fact('2027-02-24') }), ny, at('2027-02-25T04:59:00Z'))).toBe('open')
    expect(phase(edition({ closes: fact('2027-02-24') }), ny, at('2027-02-25T05:00:00Z'))).toBe('closed')
  })
})

describe('nextMoment', () => {
  const full = edition({ ...lottery, paymentDue: fact('2027-03-20') })
  test('liefert den nächsten noch nicht vergangenen Termin', () => {
    expect(nextMoment(full, race, at('2027-01-01T00:00:00Z'))).toEqual({ field: 'opens', when: '2027-02-01' })
    expect(nextMoment(full, race, at('2027-02-10T00:00:00Z'))).toEqual({ field: 'closes', when: '2027-02-24' })
    expect(nextMoment(full, race, at('2027-03-01T00:00:00Z'))).toEqual({ field: 'draw', when: '2027-03-10' })
    expect(nextMoment(full, race, at('2027-03-15T00:00:00Z'))).toEqual({ field: 'paymentDue', when: '2027-03-20' })
    expect(nextMoment(full, race, at('2027-04-01T00:00:00Z'))).toBeNull()
  })
  test('ausverkauft: kein Countdown auf Öffnung oder Fristende', () => {
    const sold = edition({ ...full, soldOut: fact(true) })
    expect(nextMoment(sold, race, at('2027-01-01T00:00:00Z'))).toEqual({ field: 'draw', when: '2027-03-10' })
  })
  test('ab Lauftag nichts mehr', () => {
    const e = edition({ paymentDue: fact('2027-10-01'), raceDay: fact('2027-09-26') })
    expect(nextMoment(e, race, at('2027-09-27T00:00:00Z'))).toBeNull()
  })
})

describe('estimateNext', () => {
  const prev: Edition = {
    id: 'test-m-2026', raceId: 'test-m', year: 2026,
    raceDay: fact('2026-09-27'), mode: fact('lottery' as const), opens: { ...fact('2026-04-02T10:00:00+02:00'), conflict: true },
    closes: fact('2026-04-30'), draw: fact('2026-05-15'), paymentDue: fact('2026-05-29'),
    fees: fact([{ amount: 100, currency: 'EUR' }]), soldOut: fact(true), needsReview: ['opens'],
  }
  const next = estimateNext(prev, '2026-12-01T00:00:00Z')
  const estimated = <T>(value: T) => ({ value, source: 'https://example.org', level: 'estimated', checkedAt: '2026-12-01T00:00:00Z' })
  test('verschiebt um 364 Tage als reines Datum und übernimmt das Verfahren', () => {
    expect(next).toEqual({
      id: 'test-m-2027', raceId: 'test-m', year: 2027,
      raceDay: estimated('2027-09-26'), mode: estimated('lottery'), opens: estimated('2027-04-01'),
      closes: estimated('2027-04-29'), draw: estimated('2027-05-14'),
    })
  })
  test('fehlende Werte bleiben weg', () => {
    expect(estimateNext(edition(), '2026-12-01T00:00:00Z')).toEqual({ id: 'test-m-2028', raceId: 'test-m', year: 2028 })
  })
})

describe('conflicts', () => {
  const others = [
    { editionId: 'a', day: '2027-10-31' },
    { editionId: 'b', day: '2027-11-07' },
    { editionId: 'c', day: '2027-11-28' },
    { editionId: 'd', day: '2027-10-04' },
  ]
  test('unter 28 Tagen in beide Richtungen, genau 28 nicht', () => {
    expect(conflicts('2027-10-31', others)).toEqual([
      { editionId: 'a', days: 0 }, { editionId: 'b', days: 7 }, { editionId: 'd', days: 27 },
    ])
    expect(conflicts('2027-11-07', others).map((c) => c.days)).toEqual([7, 0, 21])
  })
})
