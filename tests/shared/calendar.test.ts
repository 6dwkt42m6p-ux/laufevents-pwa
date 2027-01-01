// @vitest-environment node
import { expect, test } from 'vitest'
import { singleEvent, userCalendar } from '../../shared/calendar'
import type { Edition, EntryStatus, EventsFile, Fact, Level } from '../../shared/types'

const fact = <T>(value: T, level: Level = 'official'): Fact<T> => ({ value, level, source: 'https://example.org/q', checkedAt: '2027-01-01' })
const edition: Edition = {
  id: 'a-2027', raceId: 'a', year: 2027, raceDay: fact('2027-09-26'), opens: fact('2027-02-01T10:00:00+01:00'),
  closes: fact('2027-03-01'), draw: fact('2027-03-10'), paymentDue: fact('2027-03-20T23:59:00+01:00'),
}
const file = (...editions: Edition[]): EventsFile => ({
  version: 1, generatedAt: '2027-01-01T12:00:00.000Z', sources: [], editions,
  races: [{ id: 'a', name: 'Lauf A', city: 'T', country: 'DE', tz: 'Europe/Berlin', distance: 'M', url: 'https://example.org/a', alternatives: [], checklist: [] }],
})
const now = new Date('2027-01-01T12:00:00Z')
const build = (e: Edition, status?: EntryStatus, favorites = ['a'], at = now) =>
  userCalendar(file(e), { favorites, status: status ? { [e.id]: status } : {} }, at).replace(/\r\n /g, '')
const fields = (ics: string) => [...ics.matchAll(/UID:a-2027-(\w+)@laufevents/g)].map((m) => m[1])
const triggers = (ics: string, field: string) =>
  [...ics.split('BEGIN:VEVENT').find((b) => b.includes(`a-2027-${field}@`))!.matchAll(/TRIGGER:(\S+)/g)].map((m) => m[1])

test('Termine folgen dem Status', () => {
  expect(fields(build(edition))).toEqual(['opens', 'closes', 'raceDay'])
  expect(fields(build(edition, 'applied'))).toEqual(['draw', 'paymentDue', 'raceDay'])
  expect(fields(build(edition, 'accepted'))).toEqual(['paymentDue', 'raceDay'])
  expect(fields(build(edition, 'rejected'))).toEqual([])
  expect(fields(build({ ...edition, soldOut: fact(true) }))).toEqual(['raceDay'])
})
test('ohne Termine bleibt die Datei gültig', () => {
  expect(build(edition, 'rejected')).toContain('BEGIN:VTIMEZONE')
  expect(build(edition)).not.toContain('VTIMEZONE')
})
test('ohne Stern nur Ausgaben mit Status', () => {
  expect(fields(build(edition, undefined, []))).toEqual([])
  expect(fields(build(edition, 'accepted', []))).toEqual(['paymentDue', 'raceDay'])
})
test('Hinweise mit und ohne Uhrzeit', () => {
  const ics = build(edition)
  expect(ics).toContain('DTSTART:20270201T090000Z\r\nDTEND:20270201T093000Z')
  expect(triggers(ics, 'opens')).toEqual(['-PT15M', '-P1D', '-P7D'])
  expect(triggers(ics, 'closes')).toEqual(['-PT15H', '-P2DT15H'])
  expect(triggers(ics, 'raceDay')).toEqual([])
  expect(triggers(build({ ...edition, opens: fact('2027-02-01') }), 'opens')).toEqual(['PT7H', '-PT15H', '-P6DT15H'])
  expect(triggers(build(edition, 'applied'), 'draw')).toEqual(['PT9H'])
  expect(triggers(build(edition, 'applied'), 'paymentDue')).toEqual(['-P1D', '-P3D'])
})
test('geschätzt erscheint nur der Anmeldestart, als „ca.“', () => {
  const ics = build({ ...edition, opens: fact('2027-02-01', 'estimated'), closes: fact('2027-03-01', 'estimated'), raceDay: fact('2027-09-26', 'estimated') })
  expect(fields(ics)).toEqual(['opens'])
  expect(ics).toContain('SUMMARY:ca. Lauf A: Anmeldung öffnet')
  expect(triggers(ics, 'opens')).toEqual(['-P6DT15H'])
})
test('lässt lange Vergangenes weg', () => {
  expect(fields(build(edition, undefined, ['a'], new Date('2027-03-25T12:00:00Z')))).toEqual(['closes', 'raceDay'])
})
test('Einzeltermin nur für bestätigte Angaben', () => {
  expect(singleEvent(file(edition), 'a-2027', 'opens')).toContain('UID:einzeln-a-2027-opens@laufevents')
  expect(singleEvent(file({ ...edition, opens: fact('2027-02-01', 'estimated') }), 'a-2027', 'opens')).toBeNull()
  expect(singleEvent(file(edition), 'b-2027', 'opens')).toBeNull()
})
