import { describe, expect, it } from 'vitest'
import { groupNow, isStale, loadEvents, parseEvents, parseRoute, raceConflicts, cardEditions } from '../../src/lib/data'
import type { Edition, EventsFile, Race } from '../../shared/types'
import fixture from '../fixtures/events.json'

const now = new Date('2026-12-22T10:00:00+01:00')
const fact = <T>(value: T) => ({ value, level: 'official' as const, source: 'https://example.org', checkedAt: '2026-12-21T00:00:00Z' })
const race = (id: string): Race => ({ id, name: id, city: 'X', country: 'DE', tz: 'Europe/Berlin', distance: 'M',
  url: 'https://example.org', alternatives: [], checklist: [] })
const ed = (raceId: string, rest: Partial<Edition> = {}): Edition => ({ id: `${raceId}-2027`, raceId, year: 2027, ...rest })
const file = (editions: Edition[]): EventsFile =>
  ({ version: 1, generatedAt: now.toISOString(), races: editions.map((e) => race(e.raceId)), editions, sources: [] })
const ids = (l: { race: Race }[]) => l.map((x) => x.race.id)

describe('Ansicht Jetzt', () => {
  it('gruppiert offen, bald und Auslosung; Geschlossene fehlen', () => {
    const g = groupNow(file([
      ed('offen', { opens: fact('2026-12-01'), closes: fact('2027-01-01') }),
      ed('zu', { opens: fact('2026-11-01'), closes: fact('2026-12-01') }),
      ed('voll', { opens: fact('2026-11-01'), soldOut: fact(true) }),
      ed('los', { mode: fact('lottery' as const), closes: fact('2026-12-01'), draw: fact('2027-01-10') }),
      ed('bald', { opens: fact('2027-01-01') }),
      ed('leer'),
    ]), [], now)
    expect(ids(g.open)).toEqual(['offen'])
    expect(ids(g.soon)).toEqual(['bald'])
    expect(ids(g.drawing)).toEqual(['los'])
  })
  it('zieht die Grenze bei 60 Tagen', () => {
    const g = groupNow(file([
      ed('tag60', { opens: fact('2027-02-20') }),
      ed('tag61', { opens: fact('2027-02-21') }),
    ]), [], now)
    expect(ids(g.soon)).toEqual(['tag60'])
  })
  it('lässt ausgeblendete Läufe weg und sortiert nach dem nächsten Termin', () => {
    const f = file([
      ed('spaet', { opens: fact('2026-12-01'), closes: fact('2027-03-01') }),
      ed('frueh', { opens: fact('2026-12-01'), closes: fact('2027-01-01') }),
      ed('weg', { opens: fact('2026-12-01') }),
    ])
    expect(ids(groupNow(f, ['weg'], now).open)).toEqual(['frueh', 'spaet'])
  })
})

describe('Ausgaben', () => {
  const at = (year: number, rest: Partial<Edition>) => ({ ...ed('a', rest), id: `a-${year}`, year })
  const est = <T>(value: T) => ({ ...fact(value), level: 'estimated' as const })
  const pick = (...list: Edition[]) => {
    const c = cardEditions(list, race('a'), now)
    return [c.edition?.id, c.followUp?.id]
  }
  it('nimmt ohne kommende Ausgabe die letzte, ohne Ausgabe nichts', () => {
    expect(pick(at(2026, { raceDay: fact('2026-05-01') }))).toEqual(['a-2026', undefined])
    expect(pick()).toEqual([undefined, undefined])
  })
  it('bevorzugt offen vor Auslosung vor nächstem Termin', () => {
    const open = at(2029, { opens: fact('2026-12-01') })
    const drawing = at(2028, { mode: fact('lottery' as const), closes: fact('2026-12-01'), draw: fact('2027-01-10') })
    const soon = at(2027, { opens: fact('2026-12-23') })
    expect(pick(soon, drawing, open)).toEqual(['a-2029', undefined])
    expect(pick(soon, drawing)).toEqual(['a-2028', undefined])
  })
  it('nimmt sonst die Ausgabe mit dem nächsten Termin, dann die mit dem nächsten Lauftag', () => {
    expect(pick(at(2027, { opens: fact('2027-03-01') }), at(2028, { opens: fact('2027-02-01') })))
      .toEqual(['a-2028', undefined])
    expect(pick(at(2028, { raceDay: fact('2028-05-01') }), at(2027, { raceDay: fact('2027-05-01') })))
      .toEqual(['a-2027', undefined])
  })
  it.each([
    ['geschlossen', { closes: fact('2026-12-01') }],
    ['ausverkauft', { soldOut: fact(true) }],
  ])('stellt neben eine Ausgabe, die %s ist, die geschätzte nächste', (_, current) => {
    expect(pick(at(2027, { raceDay: fact('2027-05-01'), ...current }), at(2028, { opens: est('2027-04-01') })))
      .toEqual(['a-2027', 'a-2028'])
  })
  it('meldet Konflikte nur gegen beworbene Läufe und Plätze, nie gegen sich selbst', () => {
    const f = file([
      ed('a', { raceDay: fact('2027-04-04') }), ed('b', { raceDay: fact('2027-04-04') }),
      ed('c', { raceDay: fact('2027-04-18') }), ed('d', { raceDay: fact('2027-04-11') }),
    ])
    const user = { favorites: [], status: { 'a-2027': 'applied', 'b-2027': 'applied', 'c-2027': 'accepted', 'd-2027': 'rejected' } } as const
    expect(raceConflicts(f, { favorites: [], status: { ...user.status } }, f.editions[0]))
      .toEqual([{ name: 'b', days: 0, estimated: false }, { name: 'c', days: 14, estimated: false }])
  })
  it('merkt Konflikte mit geschätztem Lauftag', () => {
    const f = file([ed('a', { raceDay: fact('2027-04-04') }),
      ed('b', { raceDay: { ...fact('2027-04-04'), level: 'estimated' } })])
    expect(raceConflicts(f, { favorites: [], status: { 'b-2027': 'applied' } }, f.editions[0])[0].estimated).toBe(true)
  })
})

describe('Daten laden', () => {
  it('nimmt die Beispieldatei an', () => expect(parseEvents(fixture)?.races).toHaveLength(5))
  it.each([null, 5, {}, { version: 2 }, { version: 1, races: {} }])('lehnt %j ab', (raw) => expect(parseEvents(raw)).toBeNull())
  it('verwirft defekte Läufe und Werte statt abzustürzen', () => {
    const parsed = parseEvents({ version: 1, generatedAt: now.toISOString(), sources: [],
      races: [race('gut'), { ...race('tz'), tz: 'Nirgendwo/X' }, null],
      editions: [{ ...ed('gut'), opens: fact('irgendwann'), closes: fact('2027-01-01'), fees: fact('teuer') }, null] })
    expect(parsed?.races.map((r) => r.id)).toEqual(['gut'])
    expect(parsed?.editions).toHaveLength(1)
    expect(parsed?.editions[0].opens).toBeUndefined()
    expect(parsed?.editions[0].fees).toBeUndefined()
    expect(parsed?.editions[0].closes?.value).toBe('2027-01-01')
  })
  it('liefert bei fehlender oder defekter Datei null', async () => {
    expect(await loadEvents('u', async () => new Response('', { status: 404 }))).toBeNull()
    expect(await loadEvents('u', async () => new Response('<html>'))).toBeNull()
    expect(await loadEvents('u', async () => { throw new Error('offline') })).toBeNull()
  })
  it('gilt nach 48 h als veraltet', () => {
    const at = (h: number) => ({ ...file([]), generatedAt: new Date(now.getTime() - h * 3_600_000).toISOString() })
    expect(isStale(at(47), now)).toBe(false)
    expect(isStale(at(49), now)).toBe(true)
  })
  it('liest die Hash-Navigation', () => {
    expect(parseRoute('#/lauf/berlin-marathon')).toEqual({ view: 'race', raceId: 'berlin-marathon' })
    expect(parseRoute('#/alle')).toEqual({ view: 'all' })
    expect(parseRoute('')).toEqual({ view: 'now' })
    expect(parseRoute('#/lauf/%E0%A4%A')).toEqual({ view: 'now' })
  })
})
