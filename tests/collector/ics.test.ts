// @vitest-environment node
import { expect, test } from 'vitest'
import { toIcs } from '../../collector/ics'
import type { EventsFile, Fact, Level } from '../../shared/types'

const fact = <T>(value: T, level: Level = 'official'): Fact<T> => ({ value, level, source: 'https://example.org', checkedAt: '2026-12-22' })
const file: EventsFile = {
  version: 1, generatedAt: '2026-12-22T04:17:00.000Z', sources: [],
  races: [{ id: 'test-m', name: 'Lauf, mit; Zeichen\\ und sehr langem Namen für München-Köln-Düsseldorf', city: 'T', country: 'DE', tz: 'Europe/Berlin', distance: 'M', url: 'https://example.org', alternatives: [], checklist: [] }],
  editions: [{
    id: 'test-m-2027', raceId: 'test-m', year: 2027,
    raceDay: fact('2027-09-26'), opens: fact('2026-12-15T11:00:00+01:00'), closes: fact('2026-12-31', 'estimated'),
  }],
}
const ics = toIcs(file)
const unfolded = ics.replace(/\r\n /g, '')
const event = (uid: string) => unfolded.split('BEGIN:VEVENT').find((b) => b.includes(`UID:${uid}`))!

test('CRLF und Zeilen höchstens 75 Oktette', () => {
  expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  for (const line of ics.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75)
  expect(ics).toContain('\r\n ')
})
test('Escaping, stabile UIDs, Termine und Alarm', () => {
  expect(event('test-m-2027-opens@laufevents')).toContain('Lauf\\, mit\\; Zeichen\\\\ und')
  expect(event('test-m-2027-opens@laufevents')).toContain('DTSTART:20261215T100000Z')
  expect(event('test-m-2027-raceDay@laufevents')).toContain('DTSTART;VALUE=DATE:20270926\r\nDTEND;VALUE=DATE:20270927')
  expect(unfolded.match(/BEGIN:VALARM\r\nTRIGGER:-P1D/g)).toHaveLength(3)
  expect(unfolded).toContain('DTSTAMP:20261222T041700Z')
})
test('Schätzung trägt „ca.“ im Titel', () => {
  expect(event('test-m-2027-closes@laufevents')).toMatch(/SUMMARY:ca\. .*Anmeldung endet/)
  expect(event('test-m-2027-closes@laufevents')).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101')
  expect(event('test-m-2027-opens@laufevents')).not.toContain('ca. ')
})
