import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

vi.mock('workbox-core', () => ({ clientsClaim: vi.fn() }))
vi.mock('workbox-precaching', () => ({
  cleanupOutdatedCaches: vi.fn(), createHandlerBoundToURL: vi.fn(), precacheAndRoute: vi.fn(),
}))
vi.mock('workbox-routing', () => ({ NavigationRoute: class {}, registerRoute: vi.fn() }))
vi.mock('workbox-strategies', () => ({ NetworkFirst: class {} }))

type Listener = (event: unknown) => void
const listeners = new Map<string, Listener>()
const scope = 'https://example.org/laufevents-pwa/'
const worker = {
  __WB_MANIFEST: [],
  skipWaiting: vi.fn(),
  addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
  registration: { scope, showNotification: vi.fn(async () => {}) },
  clients: { matchAll: vi.fn(async () => []), openWindow: vi.fn(async () => {}) },
}

beforeAll(async () => {
  vi.stubGlobal('self', worker)
  // Als Variable, damit die App-Typprüfung die Worker-Datei nicht mitzieht.
  const path = '../../src/push-sw'
  await import(/* @vite-ignore */ path)
})
afterAll(() => vi.unstubAllGlobals())

async function fire(type: string, event: object) {
  const waited: Promise<unknown>[] = []
  listeners.get(type)!({ ...event, waitUntil: (p: Promise<unknown>) => waited.push(p) })
  expect(waited).toHaveLength(1)
  await waited[0]
}

describe('Service Worker', () => {
  it('zeigt zu jedem Push eine Mitteilung', async () => {
    await fire('push', { data: { text: () => '{"title":"T","body":"B"}' } })
    expect(worker.registration.showNotification).toHaveBeenCalledWith('T', expect.objectContaining({ body: 'B' }))
    await fire('push', { data: null })
    expect(worker.registration.showNotification).toHaveBeenCalledTimes(2)
  })
  it('schließt beim Tipp die Mitteilung und öffnet den Lauf', async () => {
    const close = vi.fn()
    await fire('notificationclick', { notification: { close, data: { raceId: 'offen' } } })
    expect(close).toHaveBeenCalled()
    expect(worker.clients.openWindow).toHaveBeenCalledWith(`${scope}#/lauf/offen`)
  })
})
