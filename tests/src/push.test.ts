import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deviceSupport, disablePush, enablePush, pushConfig, syncPush, testPush } from '../../src/lib/push'
import { exportData, loadPushState, savePairing, saveUser } from '../../src/lib/storage'
import { removePush, stubPush } from './pushMock'

beforeEach(() => { localStorage.clear(); savePairing('geheim-code') })
afterEach(() => { removePush(); vi.unstubAllGlobals() })

describe('Voraussetzungen', () => {
  it('ohne Build-Variablen gibt es keine Konfiguration', () => {
    expect(pushConfig()).toBeNull()
  })
  it('erkennt installierte App, Browser-Tab und fehlende Unterstützung', () => {
    expect(deviceSupport()).toBe('unsupported')
    stubPush({ standalone: false })
    expect(deviceSupport()).toBe('install')
    stubPush()
    expect(deviceSupport()).toBe('ok')
  })
})

describe('enablePush', () => {
  it('fragt zuerst die Berechtigung, abonniert und überträgt Favoriten und Status', async () => {
    const env = stubPush()
    saveUser({ favorites: ['offen'], status: {} })
    const done = enablePush()
    expect(env.calls).toEqual(['permission']) // noch im Tipp, vor jedem await
    expect(await done).toBe('')
    expect(env.calls).toEqual(['permission', 'subscribe', 'PUT /state'])
    const [url, init] = env.server.mock.calls[0]
    expect(url).toBe('https://push.example.org/state')
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer geheim-code')
    expect(JSON.parse(init?.body as string)).toEqual({
      subscription: env.state.subscription!.toJSON(), user: { favorites: ['offen'], status: {} },
    })
    const options = env.pushManager.subscribe.mock.calls[0][0]
    expect(options.userVisibleOnly).toBe(true)
    expect([...options.applicationServerKey as Uint8Array]).toEqual([4, 1, 2, 3])
    expect(loadPushState()).toBe('on')
  })
  it('ersetzt ein vorhandenes Abo', async () => {
    const env = stubPush()
    await enablePush()
    env.calls.length = 0
    await enablePush()
    expect(env.calls).toEqual(['permission', 'unsubscribe', 'subscribe', 'PUT /state'])
  })
  it('bleibt aus ohne Code, ohne Berechtigung oder bei falschem Code', async () => {
    const env = stubPush({ permission: 'denied' })
    savePairing('')
    expect(await enablePush()).toContain('Kopplungscode')
    expect(env.calls).toEqual([])
    savePairing('geheim-code')
    expect(await enablePush()).toContain('nicht erlaubt')
    env.state.permission = 'granted'
    env.state.status = 401
    const message = await enablePush()
    expect(message).toContain('Kopplungscode')
    expect(message).not.toContain('geheim-code')
    expect(loadPushState()).toBe('off')
  })
})

describe('syncPush', () => {
  it('tut nichts, solange Push aus ist', async () => {
    const env = stubPush()
    expect(await syncPush()).toBe('')
    expect(env.calls).toEqual([])
  })
  it('überträgt den neuen Stand und meldet Fehler, bis es wieder geht', async () => {
    const env = stubPush()
    await enablePush()
    saveUser({ favorites: ['bald'], status: {} })
    env.state.offline = true
    expect(await syncPush()).toContain('nicht erreichbar')
    env.state.offline = false
    env.calls.length = 0
    expect(await syncPush()).toBe('')
    expect(env.calls).toEqual(['GET /state', 'PUT /state'])
    expect(env.server.mock.calls.at(-1)![1]?.body).toContain('bald')
  })
  it('belebt eine gelöschte Adresse nicht wieder, sondern fordert neu auf', async () => {
    const env = stubPush()
    await enablePush()
    env.state.paired = false
    env.calls.length = 0
    expect(await syncPush()).toContain('erneut einschalten')
    expect(env.calls).toEqual(['GET /state'])
  })
  it('meldet ein verlorenes Abo und entzogene Berechtigung', async () => {
    const env = stubPush()
    await enablePush()
    env.state.permission = 'denied'
    expect(await syncPush()).toContain('nicht erlaubt')
    env.state.permission = 'granted'
    env.state.subscription = null
    expect(await syncPush()).toContain('erneut einschalten')
  })
})

describe('Fehlertexte und Reihenfolge', () => {
  it('verspricht beim ersten Einschalten keine Wiederholung', async () => {
    const env = stubPush()
    env.state.offline = true
    const message = await enablePush()
    expect(message).toContain('nicht erreichbar')
    expect(message).toContain('noch einmal tippen')
    expect(message).not.toContain('nächsten Öffnen')
  })
  it('unterscheidet Fehler am Gerät von Netzfehlern', async () => {
    const env = stubPush()
    env.pushManager.subscribe.mockRejectedValueOnce(new DOMException('key', 'InvalidAccessError'))
    const message = await enablePush()
    expect(message).toContain('auf diesem Gerät')
    expect(message).not.toContain('erreichbar')
  })
  it('lehnt einen Code mit unsichtbarem Zeichen ab', async () => {
    const env = stubPush()
    savePairing('geheim\u200Bcode')
    expect(await enablePush()).toContain('ungültige Zeichen')
    expect(env.calls).toEqual([])
  })
  it('hält Anfragen beim Schließen der App am Leben', async () => {
    const env = stubPush()
    await enablePush()
    await syncPush()
    for (const [, init] of env.server.mock.calls) expect(init?.keepalive).toBe(true)
  })
  it('lässt ein laufendes Übertragen vor dem Löschen fertig werden', async () => {
    const env = stubPush()
    await enablePush()
    env.calls.length = 0
    let release!: () => void
    const held = new Promise<void>((r) => { release = r })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'GET') await held
      return env.server(url, init)
    }))
    const sync = syncPush()
    await new Promise((r) => setTimeout(r, 0))
    const off = disablePush()
    await new Promise((r) => setTimeout(r, 0))
    release()
    await Promise.all([sync, off])
    expect(env.calls.filter((c) => c !== 'unsubscribe')).toEqual(['GET /state', 'PUT /state', 'DELETE /state'])
    expect(env.state.paired).toBe(false)
  })
})

describe('disablePush und testPush', () => {
  it('löscht beim Dienst und am Gerät', async () => {
    const env = stubPush()
    await enablePush()
    env.calls.length = 0
    expect(await disablePush()).toBe('')
    expect(env.calls).toEqual(['unsubscribe', 'DELETE /state'])
    expect(loadPushState()).toBe('off')
  })
  it('holt ein gescheitertes Löschen beim nächsten Abgleich nach', async () => {
    const env = stubPush()
    await enablePush()
    env.state.offline = true
    expect(await disablePush()).toContain('nicht erreichbar')
    expect(loadPushState()).toBe('removing')
    env.state.offline = false
    env.calls.length = 0
    expect(await syncPush()).toBe('')
    expect(env.calls).toEqual(['DELETE /state'])
    expect(loadPushState()).toBe('off')
  })
  it('sendet den Test und erklärt Fehler', async () => {
    const env = stubPush()
    await enablePush()
    env.calls.length = 0
    expect(await testPush()).toBe('')
    expect(env.calls).toEqual(['POST /test'])
    env.state.status = 502
    expect(await testPush()).toContain('nicht zugestellt')
    env.state.status = 410
    expect(await testPush()).toContain('erneut einschalten')
  })
  it('exportiert weder Code noch Push-Zustand', async () => {
    stubPush()
    await enablePush()
    expect(exportData(true)).not.toMatch(/geheim-code|push/)
  })
})
