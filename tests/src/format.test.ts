import { describe, expect, it } from 'vitest'
import { conflictText, countdown, feeSummary, followUpText, formatDay, formatWhen, levelLabel, phaseLabel, safeUrl } from '../../src/lib/format'

const now = new Date('2026-12-22T10:00:00+01:00')
const fact = <T>(value: T, level: 'official' | 'third-party' | 'estimated' = 'official') =>
  ({ value, level, source: 'https://example.org', checkedAt: '2026-12-21T00:00:00Z' })

describe('format', () => {
  it('nennt fehlende Uhrzeit und erfindet keine', () => {
    expect(formatWhen('2027-02-03')).toBe('03.02.2027, Uhrzeit unbekannt')
  })
  it('zeigt Zeitpunkte in deutscher Zeit', () => {
    expect(formatWhen('2027-02-03T12:00:00Z')).toBe('03.02.2027, 13:00 Uhr (deutsche Zeit)')
  })
  it('stellt bei Schätzungen „ca.“ voran, ohne Uhrzeit-Zusatz', () => {
    expect(formatWhen('2027-02-03', 'estimated')).toBe('ca. 03.02.2027')
  })
  it.each([
    ['2026-12-22', 'heute'], ['2026-12-23', 'morgen'], ['2027-01-01', 'in 10 Tagen'],
    ['2026-12-22T10:30:00+01:00', 'in 30 Min.'], ['2026-12-22T15:00:00+01:00', 'in 5 Std.'],
    ['2026-12-25T09:00:00+01:00', 'in 3 Tagen'],
  ])('zählt bis %s: %s', (when, text) => expect(countdown(when, now)).toBe(text))
  it('benennt die Verlässlichkeit', () => {
    expect(levelLabel(fact(1))).toBe('offiziell')
    expect(levelLabel(fact(1, 'third-party'))).toBe('Drittquelle')
    expect(levelLabel(fact(1, 'estimated'))).toBe('ca.')
    expect(levelLabel({ ...fact(1), conflict: true })).toBe('prüfen')
    expect(levelLabel(fact(1), true)).toBe('prüfen')
  })
  const eur = (amount: number, rest: { until?: string; note?: string } = {}) => ({ amount, currency: 'EUR', ...rest })
  const fee = (tiers: Parameters<typeof feeSummary>[0], at = now) => feeSummary(tiers, 'Europe/Berlin', at)?.replaceAll('\u00a0', ' ') ?? null

  it('zeigt die gültige Preisstufe und die nächste mit Datum', () => {
    const tiers = [eur(45, { until: '2026-12-19' }), eur(55, { until: '2027-06-19' }), eur(50, { until: '2027-03-19' })]
    expect(fee(tiers)).toBe('50 € · ab 20.03.2027: 55 €')
    expect(fee(tiers, new Date('2027-05-01T00:00:00Z'))).toBe('55 €')
    expect(fee(tiers, new Date('2027-07-01T00:00:00Z'))).toBeNull()
    expect(fee([eur(99, { until: '2027-01-05T23:59:00+01:00' }), eur(119)])).toBe('99 € · ab 06.01.2027: 119 €')
    expect(fee([{ amount: 5, currency: 'kaputt' }])).toBe('5 kaputt')
    expect(fee([])).toBeNull()
  })
  it('fasst Stufen nach Teilnehmerzahl als Spanne zusammen', () => {
    expect(fee([eur(111, { note: 'Platz 1–1.000' }), eur(176, { note: 'ab Platz 16.501' }), eur(126, { note: 'Platz 1.001–2.500' })]))
      .toBe('111–176 €, steigt mit der Teilnehmerzahl')
  })
  it.each([
    [[eur(250, { note: 'mit US-Wohnsitz' }), eur(260, { note: 'ohne US-Wohnsitz' })], '260 € (ohne US-Wohnsitz)'],
    [[eur(280, { note: 'Australien' }), eur(330, { note: 'international' })], '330 € (international)'],
    [[eur(140, { note: 'Startplatz 4.001–14.600' })], '140 € (Startplatz 4.001–14.600)'],
  ])('zeigt bei mehreren Beträgen den passenden mit Hinweis', (tiers, text) => expect(fee(tiers)).toBe(text))

  it('stellt geschätzten Lauftagen „ca.“ voran', () => {
    expect(formatDay('2028-04-02')).toBe('So 02.04.2028')
    expect(formatDay('2028-04-02', 'estimated')).toBe('ca. So 02.04.2028')
  })
  it('sagt bei geschätzten Konflikten „voraussichtlich“', () => {
    expect(conflictText({ name: 'B', days: 0, estimated: true })).toBe('Voraussichtlich am selben Tag wie B')
    expect(conflictText({ name: 'B', days: 7, estimated: true })).toBe('Voraussichtlich nur 7 Tage Abstand zu B')
    expect(conflictText({ name: 'B', days: 1, estimated: false })).toBe('Nur 1 Tag Abstand zu B')
  })
  it('benennt den Stand passend zum Wissen', () => {
    const e = { id: 'a', raceId: 'a', year: 2028 }
    expect(phaseLabel('upcoming', { ...e, opens: fact('2027-09-30', 'estimated') })).toBe('öffnet voraussichtlich')
    expect(phaseLabel('unknown', { ...e, closes: fact('2027-09-30', 'estimated') })).toBe('Termin nur geschätzt')
    expect(phaseLabel('upcoming', { ...e, opens: fact('2027-01-30') })).toBe('öffnet bald')
    expect(phaseLabel('unknown', { ...e, raceDay: fact('2027-09-30') })).toBe('Anmeldetermin unbekannt')
    expect(phaseLabel('unknown')).toBe('Termin noch nicht bekannt')
  })
  it('fasst geschlossene und geschätzte Ausgabe knapp zusammen', () => {
    const current = { id: 'a-2027', raceId: 'a', year: 2027 }
    const next = { id: 'a-2028', raceId: 'a', year: 2028 }
    const lottery = fact('lottery' as const, 'estimated')
    expect(followUpText(current, 'closed', { ...next, mode: lottery, opens: fact('2027-04-01', 'estimated') }, now))
      .toBe('2027 geschlossen · 2028: Bewerbung ca. ab 01.04.2027 (ca. in 100 Tagen)')
    expect(followUpText(current, 'sold-out', { ...next, closes: fact('2027-01-01', 'estimated') }, now))
      .toBe('2027 ausverkauft · 2028: Anmeldung ca. bis 01.01.2027 (ca. in 10 Tagen)')
    expect(followUpText(current, 'closed', next, now)).toBe('2027 geschlossen · 2028: Termin noch nicht bekannt')
  })
  it('lässt nur https-Links durch', () => {
    expect(safeUrl('https://example.org/a')).toBe('https://example.org/a')
    for (const bad of ['http://example.org', 'javascript:alert(1)', 'data:text/html,x', '/pfad', '', undefined])
      expect(safeUrl(bad)).toBeUndefined()
  })
})
