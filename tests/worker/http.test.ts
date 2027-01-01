// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { handleRequest, type Deps, type Env } from '../../worker/src/index'
import fixture from '../fixtures/events.json'
import { MemoryKV, subscriber } from './helpers'

const CODE = 'test-code-0123456789'
const ORIGIN = 'https://app.example.org'
const user = { favorites: ['offen'], status: { 'offen-2027': 'applied' as const } }
const { subscription } = subscriber()

let kv: MemoryKV
let env: Env
let send: ReturnType<typeof vi.fn<Deps['send']>>
let deps: Deps

beforeEach(() => {
  kv = new MemoryKV()
  env = {
    STATE: kv, PAIRING_CODE: CODE, VAPID_PRIVATE_KEY: 'x', VAPID_PUBLIC_KEY: 'y',
    VAPID_SUBJECT: 'https://app.example.org/x/', ALLOWED_ORIGIN: ORIGIN, EVENTS_URL: 'https://app.example.org/events.json',
  }
  send = vi.fn<Deps['send']>(async () => 201)
  deps = { send, fetch: vi.fn(), now: () => new Date('2026-12-22T10:00:00Z') }
})

interface Opts { body?: unknown; code?: string | null; origin?: string }
function call(method: string, path = '/state', { body, code = CODE, origin = ORIGIN }: Opts = {}) {
  const headers: Record<string, string> = { Origin: origin }
  if (code !== null) headers.Authorization = `Bearer ${code}`
  return handleRequest(new Request(`https://w.example.org${path}`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  }), env, deps)
}
const put = (body: unknown = { subscription, user }) => call('PUT', '/state', { body })

describe('Zugriff', () => {
  it.each([null, 'falsch', '', `${CODE}x`])('lehnt Code %s mit 401 ab', async (code) => {
    for (const [method, path] of [['GET', '/state'], ['PUT', '/state'], ['DELETE', '/state'], ['POST', '/test'], ['PUT', '/calendar'], ['DELETE', '/calendar']]) {
      expect((await call(method, path, { code })).status).toBe(401)
    }
    expect(kv.writes).toEqual([])
  })
  it('lehnt ohne gesetztes Secret alles ab', async () => {
    env.PAIRING_CODE = ''
    expect((await call('GET', '/state', { code: '' })).status).toBe(401)
  })
  it('lehnt ein fehlendes Secret auch bei „Bearer undefined“ ab', async () => {
    env.PAIRING_CODE = undefined as unknown as string
    expect((await call('GET', '/state', { code: 'undefined' })).status).toBe(401)
  })
  it('liefert auch bei einem Speicherfehler CORS-Header', async () => {
    kv.get = async () => { throw new Error('kv') }
    const res = await call('GET')
    expect(res.status).toBe(500)
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
  })
  it('gibt CORS nur für die eigene Origin frei', async () => {
    const own = await call('OPTIONS', '/state', { code: null })
    expect(own.status).toBe(204)
    expect(own.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(own.headers.get('access-control-allow-headers')).toContain('Authorization')
    expect(own.headers.get('access-control-allow-methods')).toContain('PUT')
    expect((await call('GET')).headers.get('access-control-allow-origin')).toBe(ORIGIN)
    for (const method of ['OPTIONS', 'GET']) {
      const foreign = await call(method, '/state', { origin: 'https://evil.example.org' })
      expect(foreign.headers.get('access-control-allow-origin')).toBeNull()
    }
  })
  it('kennt nur seine Pfade', async () => {
    expect((await call('GET', '/anderes')).status).toBe(404)
  })
})

describe('/state', () => {
  it('speichert, meldet und löscht alles', async () => {
    expect(await (await call('GET')).json()).toEqual({ paired: false })
    expect((await put()).status).toBe(204)
    expect(kv.json('user')).toEqual({ subscription, user })
    expect(await (await call('GET')).json()).toEqual({ paired: true })
    kv.data.set('runtime', '{}')
    expect((await call('DELETE')).status).toBe(204)
    expect(kv.data.size).toBe(0)
  })
  it('meldet eine erloschene Adresse als nicht gekoppelt, eine neue wieder', async () => {
    await put()
    kv.data.set('runtime', JSON.stringify({ goneEndpoint: subscription.endpoint }))
    expect(await (await call('GET')).json()).toEqual({ paired: false })
    await put({ subscription: { ...subscription, endpoint: 'https://web.push.apple.com/neu' }, user })
    expect(await (await call('GET')).json()).toEqual({ paired: true })
  })
  it('schreibt nur bei Änderung und nie runtime', async () => {
    await put()
    await put()
    expect(kv.writes).toEqual(['put user'])
  })
  it('lehnt mehr als 20 KB mit 413 ab', async () => {
    const big = { subscription, user: { favorites: Array.from({ length: 3000 }, (_, i) => `lauf-${i}`), status: {} } }
    expect((await put(big)).status).toBe(413)
    expect((await put('ü'.repeat(11_000))).status).toBe(413)
  })
  it.each([
    'kein json', 'null', [], {}, { subscription }, { user },
    { subscription: { ...subscription, keys: {} }, user },
    { subscription: { ...subscription, keys: { p256dh: 'kurz', auth: subscription.keys.auth } }, user },
    { subscription, user: { favorites: 'offen', status: {} } },
    { subscription, user: { favorites: [1], status: {} } },
    { subscription, user: { favorites: [], status: { a: 'vielleicht' } } },
  ])('lehnt ungültige Form %j mit 400 ab', async (body) => {
    expect((await put(body)).status).toBe(400)
    expect(kv.writes).toEqual([])
  })
  it.each([
    'http://web.push.apple.com/a', 'https://evil.example.org/a', 'https://web.push.apple.com.evil.example.org/a',
    'https://web.push.apple.com:8443/a', 'https://nutzer@web.push.apple.com/a', 'keine-url',
  ])('lehnt den Endpoint %s ab', async (endpoint) => {
    expect((await put({ subscription: { ...subscription, endpoint }, user })).status).toBe(400)
  })
  it.each([
    'https://web.push.apple.com/a', 'https://fcm.googleapis.com/fcm/send/a',
    'https://updates.push.services.mozilla.com/wpush/v2/a',
  ])('nimmt %s an', async (endpoint) => {
    expect((await put({ subscription: { ...subscription, endpoint }, user })).status).toBe(204)
  })
})

describe('POST /test', () => {
  it('sendet eine Test-Mitteilung', async () => {
    await put()
    expect((await call('POST', '/test')).status).toBe(204)
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0][0]).toEqual(subscription)
    expect(send.mock.calls[0][1].title).toContain('Test')
  })
  it('meldet fehlende Kopplung und Versandfehler', async () => {
    expect((await call('POST', '/test')).status).toBe(409)
    await put()
    send.mockResolvedValueOnce(500)
    expect((await call('POST', '/test')).status).toBe(502)
    send.mockRejectedValueOnce(new Error('netz'))
    expect((await call('POST', '/test')).status).toBe(502)
    expect(kv.json('user')).toBeDefined()
  })
  it.each([404, 410])('löscht bei %i die Adresse', async (status) => {
    await put()
    send.mockResolvedValueOnce(status)
    expect((await call('POST', '/test')).status).toBe(410)
    expect(kv.json('user')).toBeUndefined()
  })
})

describe('Kalender', () => {
  const get = (path: string) => call('GET', path, { code: null, origin: '' })
  const enable = async () => (await (await call('PUT', '/calendar', { body: user })).json() as { path: string }).path
  beforeEach(() => { deps.fetch = vi.fn(async () => Response.json(fixture)) })

  it('liefert unter der geheimen Adresse nur markierte Läufe, ohne Push', async () => {
    const path = await enable()
    expect(path).toMatch(/^\/kalender\/[0-9a-f]{40}\.ics$/)
    expect(kv.data.has('user')).toBe(false)
    const res = await get(path)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/calendar')
    const text = await res.text()
    expect(text).toContain('UID:offen-2027-raceDay@laufevents')
    expect(text).not.toContain('UID:bald-2027')
  })
  it('behält die Adresse und schreibt nur bei Änderung', async () => {
    expect(await enable()).toBe(await enable())
    expect(kv.writes).toEqual(['put calendar'])
  })
  it('verrät den Kopplungscode nicht und lehnt fremde Adressen ab', async () => {
    const path = await enable()
    expect(path).not.toContain(CODE)
    expect((await get(`/kalender/${'0'.repeat(40)}.ics`)).status).toBe(404)
    env.PAIRING_CODE = ''
    expect((await get(path)).status).toBe(404)
  })
  it('ist nach dem Ausschalten weg, „Push aus“ lässt ihn stehen', async () => {
    const path = await enable()
    await call('DELETE', '/state')
    expect((await get(path)).status).toBe(200)
    expect((await call('DELETE', '/calendar')).status).toBe(204)
    expect((await get(path)).status).toBe(404)
  })
  it('antwortet ohne Daten mit 503 statt mit leerem Kalender', async () => {
    const path = await enable()
    deps.fetch = vi.fn(async () => new Response('', { status: 500 }))
    expect((await get(path)).status).toBe(503)
    deps.fetch = vi.fn(async () => Response.json({ ...fixture, races: [], editions: [] }))
    expect((await get(path)).status).toBe(503)
  })
  it('lehnt kaputte Angaben ab', async () => {
    expect((await call('PUT', '/calendar', { body: '{' })).status).toBe(400)
    expect((await call('PUT', '/calendar', { body: { favorites: 'x', status: {} } })).status).toBe(400)
    expect((await call('PUT', '/calendar', { body: 'x'.repeat(21 * 1024) })).status).toBe(413)
  })
  it('liefert einen Einzeltermin, aber keine Schätzung und nichts Unbekanntes', async () => {
    expect(await (await get('/termin/bald-2027/opens.ics')).text()).toContain('UID:einzeln-bald-2027-opens@laufevents')
    for (const path of ['lang-2027/opens', 'bald-2027/fees', 'bald-2027/constructor', 'gibtsnicht/opens']) {
      expect((await get(`/termin/${path}.ics`)).status).toBe(404)
    }
  })
})
