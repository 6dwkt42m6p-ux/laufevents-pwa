// @vitest-environment node
import { describe, expect, test } from 'vitest'
import { editions, races } from '../../collector/catalog'
import { buildFile } from '../../collector/merge'
import { reminders } from '../../shared/reminders'
import { phase } from '../../shared/status'
import type { EventsFile, UserState } from '../../shared/types'
import { cardEditions, groupNow, listEditions } from '../../src/lib/data'

const ID = 'frankfurt-marathon'
const race = races.find((r) => r.id === ID)!
const collect = (day: string, previous: EventsFile | null = null) => buildFile({
  races: [race], catalog: editions.filter((e) => e.raceId === ID), previous, found: [], sources: [],
  now: new Date(`${day}T04:17:00Z`),
}).file
const ids = (file: EventsFile) => file.editions.map((e) => e.id)
const user = (status: UserState['status'] = {}): UserState => ({ favorites: [ID], status })

describe('Frankfurt: Anmeldung läuft bis zum Lauftag ohne bekanntes Ende', () => {
  test('höchstens 120 Tage vor dem geschätzten Start entsteht die Folgeausgabe', () => {
    expect(ids(collect('2027-06-23'))).toEqual([`${ID}-2027`])
    expect(ids(collect('2027-06-25'))).toEqual([`${ID}-2027`, `${ID}-2028`])
  })

  test.each([['ohne Status', {}], ['mit Platz 2027', { [`${ID}-2027`]: 'accepted' }]] as [string, UserState['status']][])(
    'Reminder für 2028 %s, rechtzeitig und als geschätzt erkennbar', (_, status) => {
      const next = reminders(collect('2027-09-01'), user(status)).filter((r) => r.editionId === `${ID}-2028`)
      expect(next).toHaveLength(1)
      expect(next[0].at).toBe('2027-10-15T07:00:00.000Z')
      expect(next[0].title).toContain('voraussichtlich')
      expect(next[0].body).toBe('Voraussichtlich ab 22.10.2027.')
    })

  test('die laufende Ausgabe bleibt Hauptausgabe und offen', () => {
    const file = collect('2027-09-24')
    const now = new Date('2027-09-24T10:00:00Z')
    expect(phase(file.editions[0], race, now)).toBe('open')
    expect(cardEditions(file.editions, race, now)).toEqual({ edition: file.editions[0] })
    expect(listEditions(file.editions, race, now)[0].year).toBe(2027)
    const groups = groupNow(file, [], now)
    expect(groups.open.map((e) => e.edition.year)).toEqual([2027])
    expect(groups.soon).toEqual([])
  })

  test('nach dem Lauftag verschwindet die Folgeausgabe nicht', () => {
    const after = collect('2027-11-05', collect('2027-10-01'))
    expect(ids(after)).toEqual([`${ID}-2027`, `${ID}-2028`])
    expect(cardEditions(after.editions, race, new Date('2027-11-05T10:00:00Z')).edition?.year).toBe(2028)
  })
})
