// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { buildFile, mergeFact, plausible } from '../../collector/merge'
import type { Found } from '../../collector/sources/match'
import type { Edition, EventsFile, Fact, Level, Race, SourceStatus } from '../../shared/types'

const NOW = new Date('2026-12-22T04:17:00Z')
const fact = <T>(value: T, level: Level = 'official', source = 'a', checkedAt = '2026-12-22'): Fact<T> =>
  ({ value, level, source, checkedAt })
const third = <T>(value: T, source = 'b') => fact(value, 'third-party', source)
const race: Race = {
  id: 'test-m', name: 'Testmarathon', city: 'Teststadt', country: 'DE', tz: 'Europe/Berlin', distance: 'M',
  url: 'https://example.org', alternatives: [], checklist: [],
}
const edition = (over: Partial<Edition> = {}, year = 2027): Edition => ({ id: `test-m-${year}`, raceId: 'test-m', year, ...over })
const found = (patch: Found['patch'], over: Partial<Found> = {}): Found => ({
  raceId: 'test-m', name: 'Testmarathon', url: 'https://example.org', raceDay: '2027-09-26', distance: 'M', source: 'https://liste.example', patch, ...over,
})
const file = (editions: Edition[]): EventsFile =>
  ({ version: 1, generatedAt: '2026-12-21T04:17:00Z', races: [race], editions, sources: [] })
const build = (input: { catalog?: Edition[]; previous?: Edition[]; found?: Found[]; sources?: SourceStatus[] }) => buildFile({
  races: [race], catalog: input.catalog ?? [], previous: input.previous ? file(input.previous) : null,
  found: input.found ?? [], sources: input.sources ?? [], now: NOW,
})
const get = (result: ReturnType<typeof build>, year = 2027) => result.file.editions.find((e) => e.year === year)!

describe('mergeFact', () => {
  test('offiziell schlägt Drittquelle und setzt bei Abweichung conflict', () => {
    expect(mergeFact(undefined, [third('2027-02-02'), fact('2027-02-01')])).toEqual({ ...fact('2027-02-01'), conflict: true })
    expect(mergeFact(undefined, [third('2027-02-01'), fact('2027-02-01')])).toEqual(fact('2027-02-01'))
  })
  test('reines Datum und Uhrzeit am selben Tag widersprechen sich nicht, die genauere Angabe bleibt', () => {
    const exact = fact('2026-12-21T10:59:00+01:00')
    expect(mergeFact(undefined, [fact('2026-12-21'), exact, third('2026-12-21')])).toEqual(exact)
  })
  test('zwei uneinige Drittquellen behalten den vorherigen Wert mit conflict', () => {
    const prev = third('2027-02-01', 'alt')
    expect(mergeFact(prev, [third('2027-02-02'), third('2027-02-03', 'c')])).toEqual({ ...prev, conflict: true })
    expect(mergeFact(undefined, [third('2027-02-02'), third('2027-02-03', 'c')])?.conflict).toBe(true)
  })
  test('fehlt die Quelle, bleibt der alte Wert mit altem checkedAt', () => {
    const prev = fact('2027-02-01', 'official', 'a', '2026-11-01')
    expect(mergeFact(prev, [])).toBe(prev)
    expect(mergeFact(prev, [third('2027-02-05')])).toEqual({ ...prev, conflict: true })
  })
  test('ein verschobener Termin der gleichen Stufe ersetzt den alten ohne conflict', () => {
    expect(mergeFact(third('2027-02-01'), [third('2027-02-08')])).toEqual(third('2027-02-08'))
  })
  test('ein echter Wert ersetzt die Schätzung ohne conflict', () => {
    expect(mergeFact(fact('2027-02-01', 'estimated'), [third('2027-02-08'), fact('2027-02-01', 'estimated')])).toEqual(third('2027-02-08'))
  })
  test('ein einzelner Preis, der in den offiziellen Stufen vorkommt, ist kein Widerspruch', () => {
    const tiers = fact([{ amount: 45, currency: 'EUR' }, { amount: 50, currency: 'EUR' }])
    expect(mergeFact(undefined, [tiers, third([{ amount: 45, currency: 'EUR' }])])).toEqual(tiers)
    expect(mergeFact(undefined, [tiers, third([{ amount: 99, currency: 'EUR' }])])?.conflict).toBe(true)
  })
})

describe('plausible', () => {
  test('Reihenfolge, Lauftag, Jahr und Gebühr', () => {
    const ok = edition({ raceDay: fact('2027-09-26'), opens: fact('2027-01-01'), closes: fact('2027-02-01'), draw: fact('2027-02-01') })
    expect(plausible(ok, race)).toEqual([])
    const fields = (over: Partial<Edition>) => plausible(edition(over), race).map((p) => p.split(':')[0])
    expect(fields({ opens: fact('2027-03-01'), closes: fact('2027-02-01') })).toEqual(['closes'])
    expect(fields({ closes: fact('2027-03-01'), draw: fact('2027-02-01') })).toEqual(['draw'])
    expect(fields({ opens: fact('2027-03-01'), draw: fact('2027-02-01') })).toEqual(['draw'])
    expect(fields({ closes: fact('2027-10-01'), raceDay: fact('2027-09-26') })).toEqual(['closes'])
    expect(fields({ raceDay: fact('2026-09-26') })).toEqual(['raceDay'])
    expect(fields({ fees: fact([{ amount: 5, currency: 'EUR' }]) })).toEqual(['fees'])
    expect(fields({ fees: fact([{ amount: 1200, currency: 'EUR' }]) })).toEqual(['fees'])
  })
})

describe('buildFile', () => {
  test('führt Katalog und Übersicht zusammen und nimmt den Lauftag mit Quelle der Übersicht', () => {
    const e = get(build({ catalog: [edition({ opens: fact('2027-02-01') })], found: [found({ closes: third('2027-02-20') })] }))
    expect(e.opens?.value).toBe('2027-02-01')
    expect(e.closes?.value).toBe('2027-02-20')
    expect(e.raceDay).toEqual({ value: '2027-09-26', level: 'third-party', source: 'https://liste.example', checkedAt: NOW.toISOString() })
  })
  test('mehrere Katalogteile einer Ausgabe: needsReview wird übernommen', () => {
    const e = get(build({ catalog: [edition({ opens: fact('2027-02-01') }), edition({ needsReview: ['closes'] })] }))
    expect(e.needsReview).toEqual(['closes'])
  })
  test('unplausibler Wert wird verworfen und steht in needsReview', () => {
    const e = get(build({ catalog: [edition({ opens: fact('2027-03-01') })], found: [found({ closes: third('2027-02-01') })] }))
    expect(e.closes).toBeUndefined()
    expect(e.needsReview).toEqual(['closes'])
  })
  test('bei unplausiblem Neuwert bleibt der letzte gute', () => {
    const previous = [edition({ opens: third('2027-03-01'), closes: third('2027-04-01') })]
    const e = get(build({ previous, found: [found({ opens: third('2027-03-01'), closes: third('2027-02-01') })] }))
    expect(e.closes?.value).toBe('2027-04-01')
    expect(e.needsReview).toEqual(['closes'])
  })
  test('ohne Treffer bleiben die alten Werte unverändert', () => {
    const previous = [edition({ raceDay: fact('2027-09-26'), closes: third('2027-02-20') })]
    expect(get(build({ previous })).closes).toEqual(previous[0].closes)
  })
  test('Schätzung nur nach geschlossenem Fenster und ohne bekannte Folgeausgabe', () => {
    const closed = edition({ raceDay: fact('2027-09-26'), opens: fact('2026-10-01'), closes: fact('2026-11-12') })
    const next = get(build({ catalog: [closed] }), 2028)
    expect(next.opens).toMatchObject({ value: '2027-09-30', level: 'estimated' })
    const open = edition({ opens: fact('2026-12-01'), closes: fact('2027-02-01') })
    expect(build({ catalog: [open] }).file.editions).toHaveLength(1)
    const onlyOpens = edition({ opens: fact('2026-12-19') })
    expect(build({ catalog: [onlyOpens] }).file.editions).toHaveLength(1)
  })
  test('ausverkauft zählt als geschlossen', () => {
    const sold = edition({ opens: fact('2026-12-19'), soldOut: fact(true) })
    expect(get(build({ catalog: [sold] }), 2028).opens?.level).toBe('estimated')
  })
  test('echter Wert ersetzt die gespeicherte Schätzung vollständig', () => {
    const previous = [edition({ raceDay: fact('2028-09-24', 'estimated'), opens: fact('2027-09-30', 'estimated'), draw: fact('2027-12-02', 'estimated') }, 2028)]
    const e = get(build({ previous, found: [found({ opens: third('2027-10-05') }, { raceDay: '2028-09-24' })] }), 2028)
    expect(e.opens?.value).toBe('2027-10-05')
    expect(e.draw).toBeUndefined()
  })
  test('alte Schätzwerte neben einem echten Lauftag überleben den echten Termin nicht', () => {
    const previous = [edition({ raceDay: third('2028-09-24'), opens: fact('2027-09-30', 'estimated'), draw: fact('2027-12-02', 'estimated') }, 2028)]
    const e = get(build({ previous, found: [found({ opens: third('2027-10-05') }, { raceDay: '2028-09-24' })] }), 2028)
    expect(e.opens?.value).toBe('2027-10-05')
    expect(e.draw).toBeUndefined()
  })
  test('unbekannte Läufe werden einmalig zu Vorschlägen; fremde raceIds und alte Läufe entfallen', () => {
    const unknown = found({}, { raceId: null, name: 'Riga Halbmarathon', distance: 'HM' })
    const result = build({ found: [unknown, unknown], previous: [{ id: 'weg-2027', raceId: 'weg', year: 2027 }] })
    expect(result.suggestions).toEqual([unknown])
    expect(result.file.editions).toEqual([])
    expect(result.file).toMatchObject({ version: 1, generatedAt: NOW.toISOString(), races: [race] })
  })
})

describe('soldOut ist flüchtig', () => {
  const LIST = 'https://liste.example'
  const status = (ok: boolean): SourceStatus[] => [{ id: 'liste', url: LIST, ok, checkedAt: NOW.toISOString() }]
  const sold = third(true, LIST)

  test('ein true aus irgendeiner aktuellen Quelle gewinnt gegen false, ohne conflict', () => {
    const e = get(build({ catalog: [edition({ soldOut: fact(false) })], found: [found({ soldOut: sold })] }))
    expect(e.soldOut).toEqual(sold)
  })
  test('nur die Drittquelle meldet es: level bleibt third-party', () => {
    expect(get(build({ found: [found({ soldOut: sold })] })).soldOut?.level).toBe('third-party')
  })
  test('meldet die Drittquelle es nicht mehr, verschwindet der Wert', () => {
    const previous = [edition({ opens: third('2027-02-01'), soldOut: sold })]
    expect(get(build({ previous, found: [found({})], sources: status(true) })).soldOut).toBeUndefined()
  })
  test('ist die Drittquelle ausgefallen, bleibt der letzte Stand', () => {
    const previous = [edition({ opens: third('2027-02-01'), soldOut: sold })]
    expect(get(build({ previous, sources: status(false) })).soldOut).toEqual(sold)
  })
  test('ein offizielles true im Katalog bleibt', () => {
    const e = get(build({ catalog: [edition({ soldOut: fact(true) })], found: [found({})], sources: status(true) }))
    expect(e.soldOut).toEqual(fact(true))
  })
})

describe('Toleranzen', () => {
  const day = (catalog: Partial<Edition>, patch: Found['patch'], raceDay = '2027-09-26') =>
    get(build({ catalog: [edition(catalog)], found: [found(patch, { raceDay })] }))

  test('Auslosung: bis 2 Tage Abstand kein conflict, der höherrangige Wert bleibt', () => {
    for (const other of ['2027-01-10', '2027-01-14']) {
      expect(day({ draw: fact('2027-01-12') }, { draw: third(other) }).draw).toEqual(fact('2027-01-12'))
    }
    expect(day({ draw: fact('2027-01-12') }, { draw: third('2027-01-15') }).draw?.conflict).toBe(true)
    expect(mergeFact(undefined, [third('2027-01-12'), third('2027-01-14', 'c')], 'draw')?.conflict).toBeUndefined()
    expect(mergeFact(undefined, [third('2027-01-12'), third('2027-01-14', 'c')], 'closes')?.conflict).toBe(true)
  })
  test('Lauftag: genau ein Tag daneben ist kein conflict', () => {
    expect(day({ raceDay: fact('2027-04-24') }, {}, '2027-04-25').raceDay).toEqual(fact('2027-04-24'))
    expect(day({ raceDay: fact('2027-04-24') }, {}, '2027-04-26').raceDay?.conflict).toBe(true)
  })
})

describe('Gebührengrenze je Währung', () => {
  const violations = (amount: number, currency: string) =>
    plausible(edition({ fees: fact([{ amount, currency }]) }), race).map((p) => p.split(':')[0])

  test.each([
    ['EUR USD GBP AUD', 10, 1000], ['DKK SEK NOK CZK ZAR', 100, 10_000], ['JPY', 1000, 100_000],
  ])('%s: %i bis %i', (currencies, min, max) => {
    for (const c of currencies.split(' ')) {
      expect([violations(min, c), violations(max, c)], c).toEqual([[], []])
      expect([violations(min - 1, c), violations(max + 1, c)], c).toEqual([['fees'], ['fees']])
    }
  })
  test('unbekannte Währung wird verworfen und vorgemerkt', () => {
    const e = get(build({ catalog: [edition({ opens: fact('2027-02-01'), fees: fact([{ amount: 100, currency: 'CHF' }]) })] }))
    expect(e.fees).toBeUndefined()
    expect(e.needsReview).toEqual(['fees'])
  })
})

test('ausverkaufte Ausgabe mit bekanntem opens: Folgeausgabe wird geschätzt, ohne soldOut', () => {
  const sold = edition({ raceDay: fact('2027-09-26'), opens: third('2026-11-25'), soldOut: fact(true) })
  const next = get(build({ catalog: [sold] }), 2028)
  expect(next.opens).toMatchObject({ value: '2027-11-24', level: 'estimated' })
  expect(next.soldOut).toBeUndefined()
})

test('needsReview ist eine sortierte Liste reiner Feldnamen, so wie die App sie liest', () => {
  const allowed = ['opens', 'closes', 'draw', 'paymentDue', 'raceDay', 'mode', 'fees', 'soldOut']
  const e = get(build({ catalog: [
    edition({ raceDay: fact('2026-09-26'), opens: fact('2027-03-01'), closes: fact('2027-02-01'), fees: fact([{ amount: 1, currency: 'EUR' }]) }),
    edition({ needsReview: ['mode', 'closes'] }),
  ] }))
  expect(e.needsReview).toEqual(['closes', 'fees', 'mode', 'raceDay'])
  for (const field of e.needsReview!) expect(allowed).toContain(field)
})

describe('letzter guter Wert bei ausgefallener Regel', () => {
  const tiers = (amount: number) => [{ amount, currency: 'EUR' }]
  const catalog = (checkedAt = '2026-12-22', draw = '2027-01-12', amount = 100) =>
    edition({ draw: fact(draw, 'official', 'seite', checkedAt), fees: fact(tiers(amount), 'official', 'seite', checkedAt) })
  const rule = (day: string) => edition({
    draw: fact('2027-01-19', 'official', 'seite', `${day}T04:17:00.000Z`),
    fees: fact(tiers(120), 'official', 'seite', `${day}T04:17:00.000Z`),
  })
  const run = (catalogs: Edition[], previous?: Edition) =>
    get(build({ catalog: catalogs, previous: previous && [previous] }))

  test('Katalog, Regel mit neuem Wert, Ausfall, Regel wieder da, Handkorrektur', () => {
    const first = run([catalog(), rule('2026-12-23')])
    expect(first.draw).toMatchObject({ value: '2027-01-19', conflict: true })
    const failed = run([catalog()], first)
    expect(failed.draw).toEqual(first.draw)
    expect(failed.fees).toEqual(first.fees)
    expect(run([catalog()], failed).draw).toEqual(first.draw)
    const back = run([catalog(), rule('2026-12-26')], failed)
    expect(back.draw).toMatchObject({ value: '2027-01-19', checkedAt: '2026-12-26T04:17:00.000Z', conflict: true })
    expect(back.fees?.value).toEqual(tiers(120))
    const corrected = run([catalog('2026-12-28', '2027-01-26', 130)], back)
    expect(corrected.draw).toEqual(fact('2027-01-26', 'official', 'seite', '2026-12-28'))
    expect(corrected.fees).toEqual(fact(tiers(130), 'official', 'seite', '2026-12-28'))
  })
  test('auch eine Abweichung innerhalb der Toleranz fällt nicht auf den alten Stand zurück', () => {
    const prev = fact('2027-01-13', 'official', 'seite', '2026-12-23')
    expect(mergeFact(prev, [fact('2027-01-12')], 'draw')).toEqual(prev)
  })
})

describe('ausgefallene Drittquelle', () => {
  const prev = third('2027-02-03', 'https://eins.example')
  const other = [third('2027-02-24', 'https://zwei.example')]
  const down: SourceStatus = { id: 'eins', url: 'https://eins.example', ok: false, checkedAt: NOW.toISOString() }

  test('der letzte gute Wert bleibt mit conflict, solange seine Quelle ausgefallen ist', () => {
    const catalog = [edition()]
    const run = (sources: SourceStatus[]) => get(build({
      catalog, previous: [edition({ opens: prev })], found: [found({ opens: other[0] })], sources,
    }))
    expect(run([down]).opens).toEqual({ ...prev, conflict: true })
    expect(run([]).opens).toEqual(other[0])
  })
  test('für offizielle Werte entscheidet das Prüfdatum: die Handkorrektur gewinnt auch beim Ausfall', () => {
    const old = fact('2027-02-03', 'official', 'seite', '2026-12-01')
    const corrected = fact('2027-02-24', 'official', 'seite', '2026-12-22')
    expect(mergeFact(old, [corrected], 'opens', new Set(['seite']))).toEqual(corrected)
  })
})

test('der Hinweis zum Lauftag kommt aus dem Katalog in die Ausgabe', () => {
  const note = 'Zwei Lauftage'
  expect(get(build({ catalog: [edition({ raceDay: fact('2027-09-26'), raceDayNote: note })] })).raceDayNote).toBe(note)
})
