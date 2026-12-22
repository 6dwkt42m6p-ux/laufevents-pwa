import { describe, expect, it } from 'vitest'
import { countdown, formatFee, formatWhen, levelLabel, safeUrl } from '../../src/lib/format'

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
  it('zeigt die aktuell gültige Preisstufe', () => {
    const tiers = [{ amount: 99, currency: 'EUR', until: '2027-01-05' }, { amount: 119, currency: 'EUR' }]
    expect(formatFee(tiers, 'Europe/Berlin', now)).toBe('99\u00a0€')
    expect(formatFee(tiers, 'Europe/Berlin', new Date('2027-02-01T00:00:00Z'))).toBe('119\u00a0€')
    expect(formatFee([{ amount: 5, currency: 'kaputt' }], 'Europe/Berlin', now)).toBe('5 kaputt')
    expect(formatFee([], 'Europe/Berlin', now)).toBeNull()
  })
  it('lässt nur https-Links durch', () => {
    expect(safeUrl('https://example.org/a')).toBe('https://example.org/a')
    for (const bad of ['http://example.org', 'javascript:alert(1)', 'data:text/html,x', '/pfad', '', undefined])
      expect(safeUrl(bad)).toBeUndefined()
  })
})
