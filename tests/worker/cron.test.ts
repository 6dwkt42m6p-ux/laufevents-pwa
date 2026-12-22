// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EventsFile, UserState } from '../../shared/types'
import { runCron, type Deps, type Env } from '../../worker/src/index'
import { MemoryKV, subscriber } from './helpers'

const { subscription } = subscriber()
const fact = <T>(value: T, level: 'official' | 'estimated' = 'official') =>
  ({ value, level, source: 'https://example.org', checkedAt: '2026-12-22T00:00:00Z' })
const race = (id: string) => ({
  id, name: `Lauf ${id}`, city: 'Ort', country: 'DE', tz: 'Europe/Berlin', distance: 'M' as const,
  url: 'https://example.org', alternatives: [], checklist: [],
})
// opens 01.04.2027 10:00 Berlin: 7-Tage-Reminder am 25.03. um 09:00 Berlin = 08:00Z
const base = (): EventsFile => ({
  version: 1, generatedAt: '2027-03-25T04:00:00Z', sources: [],
  races: [race('a'), race('b')],
  editions: [
    { id: 'a-2027', raceId: 'a', year: 2027, opens: fact('2027-04-01T10:00:00+02:00') },
    { id: 'b-2027', raceId: 'b', year: 2027, closes: fact('2027-06-01') },
  ],
})

let kv: MemoryKV
let env: Env
let file: EventsFile | null
let now: Date
let send: ReturnType<typeof vi.fn<Deps['send']>>
let fetch: ReturnType<typeof vi.fn>
let deps: Deps

const pair = (user: UserState = { favorites: ['a'], status: {} }, sub = subscription) =>
  kv.data.set('user', JSON.stringify({ subscription: sub, user }))
const run = async (at?: string) => {
  if (at) now = new Date(at)
  // Frische Daten, außer der Test setzt sie bewusst alt.
  await runCron(env, deps)
}
const titles = () => send.mock.calls.map((c) => c[1].title)

beforeEach(() => {
  kv = new MemoryKV()
  env = {
    STATE: kv, PAIRING_CODE: 'c', VAPID_PRIVATE_KEY: 'x', VAPID_PUBLIC_KEY: 'y', VAPID_SUBJECT: 'https://example.org/',
    ALLOWED_ORIGIN: 'https://example.org', EVENTS_URL: 'https://example.org/events.json',
  }
  file = base()
  now = new Date('2027-03-25T08:00:00Z')
  send = vi.fn<Deps['send']>(async () => 201)
  fetch = vi.fn(async () => (file ? new Response(JSON.stringify(file)) : new Response('weg', { status: 503 })))
  deps = { send, fetch: fetch as unknown as Deps['fetch'], now: () => now }
})

describe('Reminder', () => {
  it('tut ohne Kopplung nichts', async () => {
    await run()
    expect(fetch).not.toHaveBeenCalled()
    expect(kv.writes).toEqual([])
  })
  it('sendet genau einmal, mit dem Schlüssel als tag', async () => {
    pair()
    await run()
    await run('2027-03-25T08:05:00Z')
    expect(send).toHaveBeenCalledOnce()
    const key = 'a-2027|opens|7d|2027-04-01T08:00:00.000Z'
    expect(send.mock.calls[0][1]).toMatchObject({ tag: key, raceId: 'a', title: 'Lauf a: Anmeldung öffnet in 7 Tagen' })
    expect(send.mock.calls[0][2]).toBe(6 * 3600)
    expect(Object.keys(kv.json('runtime').sent)).toEqual([key])
    // gleich nach dem Versand, danach der erstmals gemerkte Stand des Favoriten; der zweite Lauf schreibt nicht
    expect(kv.writes).toEqual(['put runtime', 'put runtime'])
  })
  it.each([500, 429, 'Fehler'])('lässt den Reminder nach %s offen', async (result) => {
    pair()
    if (typeof result === 'number') send.mockResolvedValueOnce(result)
    else send.mockRejectedValueOnce(new Error(result))
    await run()
    expect(kv.json('runtime').sent).toEqual({})
    await run('2027-03-25T08:05:00Z')
    expect(send).toHaveBeenCalledTimes(2)
    expect(Object.keys(kv.json('runtime').sent)).toHaveLength(1)
  })
  it('holt Verspätetes bis 6 Stunden nach, später nicht', async () => {
    pair()
    await run('2027-03-25T14:01:00Z')
    expect(send).not.toHaveBeenCalled()
    await run('2027-03-25T13:59:00Z')
    expect(send).toHaveBeenCalledOnce()
  })
  it('entfernt Versandschlüssel nach 400 Tagen', async () => {
    pair()
    kv.data.set('runtime', JSON.stringify({ sent: { alt: '2026-02-01T00:00:00Z', neu: '2026-05-01T00:00:00Z' } }))
    await run('2027-03-24T00:00:00Z')
    expect(Object.keys(kv.json('runtime').sent)).toEqual(['neu'])
  })
  it('kommt mit kaputtem KV-Inhalt zurecht', async () => {
    pair()
    kv.data.set('runtime', 'kein json')
    await run()
    expect(send).toHaveBeenCalledOnce()
  })
  it.each([404, 410])('merkt sich bei %i die erloschene Adresse, ohne user anzufassen', async (status) => {
    pair({ favorites: ['a', 'b'], status: {} })
    file!.editions[1].closes = fact('2027-03-28')
    send.mockResolvedValue(status)
    await run()
    expect(send).toHaveBeenCalledOnce()
    expect(kv.json('runtime').goneEndpoint).toBe(subscription.endpoint)
    await run('2027-03-25T08:05:00Z')
    expect(send).toHaveBeenCalledOnce()
    expect(kv.writes).toEqual(['put runtime'])
  })
  it('bedient eine neu gekoppelte Adresse trotz gemerkter alter', async () => {
    pair()
    send.mockResolvedValueOnce(410)
    await run()
    const fresh = subscriber('https://web.push.apple.com/neu').subscription
    pair(undefined, fresh)
    await run('2027-03-25T08:05:00Z')
    expect(send).toHaveBeenCalledTimes(2)
    expect(send.mock.calls[1][0].endpoint).toBe(fresh.endpoint)
  })
  it('sendet bei nur anderer Schreibweise des Termins nicht erneut', async () => {
    pair()
    await run()
    file!.editions[0].opens = fact('2027-04-01T08:00:00Z')
    await run('2027-03-25T08:05:00Z')
    expect(send).toHaveBeenCalledOnce()
  })
})

describe('Push aus während eines Laufs', () => {
  it('legt nach dem Löschen nichts wieder an', async () => {
    pair()
    send.mockImplementationOnce(async () => { kv.data.clear(); return 201 })
    await run()
    expect([...kv.data.keys()]).toEqual([])
  })
  it('räumt ein liegengebliebenes runtime weg', async () => {
    kv.data.set('runtime', '{}')
    await run()
    expect(kv.data.size).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('Sichern nach dem Versand', () => {
  // ein fälliger Reminder (a) und eine Terminänderung (b)
  const both = async () => {
    pair({ favorites: ['a', 'b'], status: {} })
    await run('2027-03-24T08:00:00Z')
    kv.writes = []
    file!.editions[1].closes = fact('2027-06-03')
  }

  it('sichert den Reminder, bevor die Terminmeldung rausgeht', async () => {
    await both()
    let stored: string[] = []
    send.mockImplementation(async (_s, note) => {
      if (note.tag.includes('change')) stored = Object.keys(kv.json('runtime').sent)
      return 201
    })
    await run('2027-03-25T08:00:00Z')
    expect(stored).toHaveLength(1)
  })
  it('sendet nach gescheitertem Schreiben nichts weiter', async () => {
    await both()
    kv.put = async () => { throw new Error('KV-Limit') }
    await expect(run('2027-03-25T08:00:00Z')).rejects.toThrow('KV-Limit')
    expect(send).toHaveBeenCalledOnce()
  })
})

describe('geänderte Termine', () => {
  const quiet = '2027-03-01T08:00:00Z'
  beforeEach(() => { file!.generatedAt = quiet })

  it('meldet beim ersten Lauf und bei neuem Favoriten nichts', async () => {
    pair()
    await run(quiet)
    pair({ favorites: ['a', 'b'], status: {} })
    await run('2027-03-01T08:05:00Z')
    expect(send).not.toHaveBeenCalled()
  })
  it('meldet einen geänderten Termin genau einmal', async () => {
    pair()
    await run(quiet)
    file!.editions[0].opens = fact('2027-04-03')
    await run('2027-03-01T08:05:00Z')
    await run('2027-03-01T08:10:00Z')
    expect(titles()).toEqual(['Lauf a: Termin geändert'])
    expect(send.mock.calls[0][1]).toMatchObject({ tag: 'a-2027|change|opens=2027-04-03', raceId: 'a' })
    expect(send.mock.calls[0][1].body).toContain('03.04.2027 (Uhrzeit unbekannt)')
  })
  it('meldet einen neuen Termin eines schon gesehenen Favoriten', async () => {
    pair()
    await run(quiet)
    file!.editions[0].closes = fact('2027-05-01T23:59:00+02:00')
    await run('2027-03-01T08:05:00Z')
    expect(titles()).toEqual(['Lauf a: Neuer Termin'])
    expect(send.mock.calls[0][1].body).toContain('23:59 Uhr')
  })
  it('bündelt die Termine einer Ausgabe in eine Meldung und wiederholt sie als Ganzes', async () => {
    pair()
    await run(quiet)
    file!.editions[0].opens = fact('2027-04-03')
    file!.editions[0].closes = fact('2027-05-01')
    file!.editions[0].raceDay = fact('2027-09-01')
    send.mockResolvedValueOnce(500)
    await run('2027-03-01T08:05:00Z')
    await run('2027-03-01T08:10:00Z')
    await run('2027-03-01T08:15:00Z')
    expect(titles()).toEqual(['Lauf a: Termine geändert', 'Lauf a: Termine geändert'])
    const { body } = send.mock.calls[1][1]
    for (const part of ['Anmeldestart: 03.04.2027', 'Anmeldefrist: 01.05.2027', 'Lauftag: 01.09.2027']) {
      expect(body).toContain(part)
    }
  })
  it('meldet eine neue Schreibweise desselben Zeitpunkts nicht', async () => {
    pair()
    await run(quiet)
    file!.editions[0].opens = fact('2027-04-01T08:00:00Z')
    await run('2027-03-01T08:05:00Z')
    expect(send).not.toHaveBeenCalled()
  })
  it('ignoriert Schätzungen und Vergangenes', async () => {
    pair()
    await run(quiet)
    file!.editions[0].opens = fact('2027-04-09', 'estimated')
    file!.editions[0].closes = fact('2027-02-01')
    await run('2027-03-01T08:05:00Z')
    expect(send).not.toHaveBeenCalled()
  })
  it('meldet nach einer Absage keine Termine', async () => {
    pair({ favorites: ['a'], status: { 'a-2027': 'rejected' } })
    await run(quiet)
    file!.editions[0].opens = fact('2027-04-03')
    await run('2027-03-01T08:05:00Z')
    expect(send).not.toHaveBeenCalled()
  })
  it('versucht die Meldung nach einem Versandfehler erneut', async () => {
    pair()
    await run(quiet)
    file!.editions[0].opens = fact('2027-04-03')
    send.mockResolvedValueOnce(500)
    await run('2027-03-01T08:05:00Z')
    await run('2027-03-01T08:10:00Z')
    await run('2027-03-01T08:15:00Z')
    expect(send).toHaveBeenCalledTimes(2)
  })
})

describe('Wächter', () => {
  beforeEach(() => { file!.generatedAt = '2027-03-01T00:00:00Z'; pair({ favorites: [], status: {} }) })

  it('warnt bei mehr als 48 h höchstens einmal in 24 h', async () => {
    await run('2027-03-03T00:00:00Z')
    expect(send).not.toHaveBeenCalled()
    await run('2027-03-03T00:05:00Z')
    await run('2027-03-03T23:00:00Z')
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][1]).toMatchObject({ tag: 'stale' })
    await run('2027-03-04T00:05:00Z')
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('wirft nicht ohne events.json und nutzt den zuletzt gesehenen Stand', async () => {
    await run('2027-03-01T01:00:00Z')
    file = null
    await run('2027-03-02T01:00:00Z')
    expect(send).not.toHaveBeenCalled()
    fetch.mockRejectedValueOnce(new Error('netz'))
    await run('2027-03-03T01:00:00Z')
    expect(send).toHaveBeenCalledOnce()
  })
  it('wirft auch nie, wenn noch nichts gesehen wurde', async () => {
    file = null
    await expect(runCron(env, deps)).resolves.toBeUndefined()
    expect(send).not.toHaveBeenCalled()
  })
  it.each(['nie erreichbar', 'unlesbares Datum'])('warnt 48 h nach dem ersten Lauf: %s', async (case_) => {
    if (case_ === 'nie erreichbar') file = null
    else file!.generatedAt = 'gestern'
    await run('2027-03-01T00:00:00Z')
    await run('2027-03-03T00:00:00Z')
    expect(send).not.toHaveBeenCalled()
    await run('2027-03-03T00:05:00Z')
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][1]).toMatchObject({ tag: 'stale' })
  })
  it('wiederholt eine gescheiterte Warnung', async () => {
    send.mockResolvedValueOnce(500)
    await run('2027-03-05T00:00:00Z')
    await run('2027-03-05T00:05:00Z')
    expect(send).toHaveBeenCalledTimes(2)
  })
})
