import { expect, test } from 'vitest'
import { addDays, dayIn, endOf, isDateOnly, localIso, zoned } from '../../shared/time'

test('zoned beachtet Sommer- und Winterzeit', () => {
  expect(zoned('2027-02-03', 9, 'Europe/Berlin').toISOString()).toBe('2027-02-03T08:00:00.000Z')
  expect(zoned('2027-07-03', 9, 'Europe/Berlin').toISOString()).toBe('2027-07-03T07:00:00.000Z')
  expect(zoned('2027-03-28', 9, 'Europe/Berlin').toISOString()).toBe('2027-03-28T07:00:00.000Z')
})
test('Datumsrechnung', () => {
  expect(addDays('2027-02-27', 3)).toBe('2027-03-02')
  expect(dayIn('2027-02-03T23:30:00Z', 'Europe/Berlin')).toBe('2027-02-04')
  expect(dayIn('2027-02-03', 'Asia/Tokyo')).toBe('2027-02-03')
  expect(isDateOnly('2027-02-03')).toBe(true)
})
test('Datum ohne Uhrzeit endet um Mitternacht in der Zeitzone des Laufs', () => {
  expect(endOf('2027-02-24', 'America/New_York').toISOString()).toBe('2027-02-25T05:00:00.000Z')
  expect(endOf('2027-02-24T17:00:00Z', 'America/New_York').toISOString()).toBe('2027-02-24T17:00:00.000Z')
})
test('exakte Zeitpunkte tragen den Offset des Laufs, nie Z', () => {
  expect(localIso('2026-12-15', 11, 0, 'Europe/Madrid')).toBe('2026-12-15T11:00:00+01:00')
  expect(localIso('2027-06-21', 10, 59, 'Europe/Madrid')).toBe('2027-06-21T10:59:00+02:00')
  expect(localIso('2027-05-04', 9, 30, 'Australia/Sydney')).toBe('2027-05-04T09:30:00+10:00')
  expect(localIso('2027-01-04', 12, 0, 'America/New_York')).toBe('2027-01-04T12:00:00-05:00')
  expect(localIso('2027-01-04', 12, 0, 'Europe/London')).toBe('2027-01-04T12:00:00+00:00')
})
