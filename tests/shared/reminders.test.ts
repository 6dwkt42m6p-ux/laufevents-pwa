import { describe, expect, test } from 'vitest'
import { due, reminders } from '../../shared/reminders'
import type { Edition, EntryStatus, EventsFile, Fact, Level, Race } from '../../shared/types'

const fact = <T>(value: T, level: Level = 'official'): Fact<T> =>
  ({ value, source: 'https://example.org', level, checkedAt: '2027-01-01T00:00:00Z' })
const race = (id: string, tz: string): Race => ({
  id, name: 'Testmarathon', city: 'Teststadt', country: 'DE', tz, distance: 'M',
  url: 'https://example.org', alternatives: [], checklist: [],
})
const file = (e: Partial<Edition>, tz = 'Europe/Berlin'): EventsFile => ({
  version: 1, generatedAt: '2027-01-01T00:00:00Z', races: [race('test-m', tz)],
  editions: [{ id: 'test-m-2027', raceId: 'test-m', year: 2027, ...e }], sources: [],
})
const make = (e: Partial<Edition>, status?: EntryStatus, tz?: string) =>
  reminders(file(e, tz), { favorites: ['test-m'], status: status ? { 'test-m-2027': status } : {} })
const times = (e: Partial<Edition>, status?: EntryStatus, tz?: string) => make(e, status, tz).map((r) => r.at)

const opensAt = '2027-04-01T08:00:00Z'

describe('reminders', () => {
  test('nur Favoriten', () => {
    expect(reminders(file({ opens: fact(opensAt) }), { favorites: [], status: {} })).toEqual([])
  })
  test('Öffnung mit Uhrzeit: 7 Tage, 1 Tag (Sommerzeitwechsel), 15 Minuten', () => {
    expect(times({ opens: fact(opensAt) })).toEqual([
      '2027-03-25T08:00:00.000Z', '2027-03-31T07:00:00.000Z', '2027-04-01T07:45:00.000Z',
    ])
  })
  test('Felder der Reminder', () => {
    const [first] = make({ opens: fact(opensAt) })
    expect(first).toMatchObject({
      key: `test-m-2027|opens|7d|${new Date(opensAt).toISOString()}`, raceId: 'test-m', editionId: 'test-m-2027',
      until: '2027-03-25T14:00:00.000Z',
    })
    expect(first.title).toContain('Testmarathon')
    expect(first.body).toContain('01.04.2027, 10:00 Uhr')
  })
  test('reines Datum: 9 Uhr, am Öffnungstag 7 Uhr', () => {
    const list = make({ opens: fact('2027-04-01') })
    expect(list.map((r) => r.at)).toEqual([
      '2027-03-25T08:00:00.000Z', '2027-03-31T07:00:00.000Z', '2027-04-01T05:00:00.000Z',
    ])
    expect(list[0].body).toContain('Uhrzeit unbekannt')
  })
  test('closes: 3 Tage und 1 Tag', () => {
    expect(times({ closes: fact('2027-02-24') })).toEqual(['2027-02-21T08:00:00.000Z', '2027-02-23T08:00:00.000Z'])
  })
  test('jede befristete Preisstufe: 3 Tage und 1 Tag, mit Betrag', () => {
    const list = make({ fees: fact([
      { amount: 90, currency: 'EUR', until: '2027-02-24' },
      { amount: 110, currency: 'EUR', until: '2027-05-31' },
      { amount: 130, currency: 'EUR' },
    ]) })
    expect(list.map((r) => r.at)).toEqual([
      '2027-02-21T08:00:00.000Z', '2027-02-23T08:00:00.000Z', '2027-05-28T07:00:00.000Z', '2027-05-30T07:00:00.000Z',
    ])
    expect(list[0].body).toContain('90 EUR')
  })
  test('Preisstufen mit gleichem Ende ergeben keine doppelten Schlüssel', () => {
    const fees = fact([{ amount: 90, currency: 'EUR', until: '2027-02-24' }, { amount: 95, currency: 'EUR', until: '2027-02-24' }])
    expect(make({ fees })).toHaveLength(2)
  })
  test('draw nur nach beworben, paymentDue auch nach Platz', () => {
    const e = { draw: fact('2027-03-10'), paymentDue: fact('2027-03-20') }
    expect(times(e)).toEqual([])
    expect(times(e, 'accepted')).toEqual(['2027-03-17T08:00:00.000Z', '2027-03-19T08:00:00.000Z'])
    expect(times(e, 'rejected')).toEqual([])
    expect(times(e, 'applied')).toEqual([
      '2027-03-10T08:00:00.000Z', '2027-03-17T08:00:00.000Z', '2027-03-19T08:00:00.000Z',
    ])
  })
  test('jeder Status und ausverkauft unterdrücken Öffnung, Frist und Preis', () => {
    const e = {
      opens: fact(opensAt), closes: fact('2027-04-30'),
      fees: fact([{ amount: 90, currency: 'EUR', until: '2027-04-15' }]),
    }
    expect(times(e)).toHaveLength(7)
    for (const status of ['applied', 'accepted', 'rejected'] as const) expect(times(e, status)).toEqual([])
    expect(times({ ...e, soldOut: fact(true) })).toEqual([])
  })
  test('geschätzt: nur Öffnung 7 Tage vorher, mit „voraussichtlich“', () => {
    const list = make({
      opens: fact('2027-04-01', 'estimated'), closes: fact('2027-04-30', 'estimated'), draw: fact('2027-05-14', 'estimated'),
    })
    expect(list.map((r) => r.at)).toEqual(['2027-03-25T08:00:00.000Z'])
    expect(`${list[0].title} ${list[0].body}`).toContain('voraussichtlich')
    expect(make({ draw: fact('2027-05-14', 'estimated') }, 'applied')).toEqual([])
  })
  test('Sydney: Berliner Kalendertag zählt, auch bei Öffnung nachts', () => {
    // 10:00 in Sydney = 02:00 in Berlin
    expect(times({ opens: fact('2027-05-04T10:00:00+10:00') }, undefined, 'Australia/Sydney')).toEqual([
      '2027-04-27T07:00:00.000Z', '2027-05-03T07:00:00.000Z', '2027-05-03T23:45:00.000Z',
    ])
  })
  test('Sydney, reines Datum: der 7-Uhr-Reminder am Öffnungstag bleibt gültig', () => {
    const list = make({ opens: fact('2027-05-04') }, undefined, 'Australia/Sydney')
    expect(list[2]).toMatchObject({ at: '2027-05-04T05:00:00.000Z', until: '2027-05-04T11:00:00.000Z' })
  })
  test('Reminder nach dem Ereignis entfallen', () => {
    // Frist 01:00 Berlin, der 9-Uhr-Reminder des Vortags kommt, ein späterer nicht
    expect(times({ closes: fact('2027-05-04T09:00:00+10:00') }, undefined, 'Australia/Sydney')).toEqual([
      '2027-05-01T07:00:00.000Z', '2027-05-03T07:00:00.000Z',
    ])
  })
  test('Auslosung vor 9 Uhr Berlin: Reminder am Vortag mit „morgen früh“', () => {
    const list = make({ draw: fact('2027-05-04T09:00:00+10:00') }, 'applied', 'Australia/Sydney')
    expect(list.map((r) => r.at)).toEqual(['2027-05-03T07:00:00.000Z'])
    expect(list[0].title).toContain('Auslosung morgen früh')
    // genau 9:00 Berlin: am Tag selbst wäre der Reminder schon zu spät
    expect(times({ draw: fact('2027-03-10T09:00:00+01:00') }, 'applied')).toEqual(['2027-03-09T08:00:00.000Z'])
  })
  test('Auslosung ab 9 Uhr oder ohne Uhrzeit: Reminder am Tag mit „heute“', () => {
    for (const when of ['2027-03-10T12:00:00+01:00', '2027-03-10']) {
      const [r] = make({ draw: fact(when) }, 'applied')
      expect(r.at).toBe('2027-03-10T08:00:00.000Z')
      expect(r.title).toContain('Auslosung heute')
    }
  })
})

describe('due', () => {
  const all = make({ opens: fact(opensAt) })
  const keys = (now: string, sent: Record<string, string> = {}) => due(all, sent, new Date(now)).map((r) => r.key.split('|')[2])

  test('ab at bis vor until', () => {
    expect(keys('2027-03-25T07:59:00Z')).toEqual([])
    expect(keys('2027-03-25T08:00:00Z')).toEqual(['7d'])
    expect(keys('2027-03-25T13:59:00Z')).toEqual(['7d'])
    expect(keys('2027-03-25T14:00:00Z')).toEqual([])
  })
  test('schon gesendet', () => {
    expect(keys('2027-03-25T08:00:00Z', { [`test-m-2027|opens|7d|${new Date(opensAt).toISOString()}`]: '2027-03-25T08:00:00Z' })).toEqual([])
  })
  test('andere Schreibweise desselben Zeitpunkts behält den Schlüssel', () => {
    const utc = make({ opens: fact(new Date(opensAt).toISOString()) })
    expect(utc.map((r) => r.key)).toEqual(all.map((r) => r.key))
  })
  test('15-Minuten-Reminder nie nach der Öffnung', () => {
    expect(keys('2027-04-01T07:59:00Z')).toEqual(['15m'])
    expect(keys('2027-04-01T08:00:00Z')).toEqual([])
  })
  test('verschobener Termin bekommt einen neuen Schlüssel', () => {
    const moved = make({ opens: fact('2027-04-02T08:00:00Z') })
    const sent = Object.fromEntries(all.map((r) => [r.key, r.at]))
    expect(due(moved, sent, new Date('2027-03-26T08:00:00Z'))).toHaveLength(1)
  })
})
