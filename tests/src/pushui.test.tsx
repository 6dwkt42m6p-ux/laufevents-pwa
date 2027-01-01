import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import fixture from '../fixtures/events.json'
import { removePush, stubPush } from './pushMock'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root
let host: HTMLDivElement

beforeEach(() => {
  localStorage.clear()
  location.hash = '#/einstellungen'
  window.scrollTo = () => {}
  host = document.body.appendChild(document.createElement('div'))
})
afterEach(() => { act(() => root.unmount()); host.remove(); removePush(); vi.unstubAllGlobals(); vi.useRealTimers() })

const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)) })
async function open() {
  root = createRoot(host)
  await act(async () => root.render(<App />))
  await settle()
}
const button = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === label)
async function click(label: string) {
  await act(async () => button(label)!.click())
  await settle()
}
async function enterCode(code: string) {
  const input = host.querySelector<HTMLInputElement>('input[type="password"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, code)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Code speichern')
}

describe('Einstellungen: Push', () => {
  it('erklärt im Browser-Tab den Home-Bildschirm statt einen Knopf zu zeigen', async () => {
    stubPush({ standalone: false })
    await open()
    expect(host.textContent).toContain('Zum Home-Bildschirm')
    expect(button('Push einschalten')).toBeUndefined()
  })
  it('koppelt, schaltet ein, testet und schaltet aus', async () => {
    const env = stubPush()
    await open()
    const input = host.querySelector<HTMLInputElement>('input[type="password"]')!
    expect(input.autocomplete).toBe('off')
    await enterCode('  geheim-code ')
    expect(JSON.parse(localStorage.getItem('laufevents.pairing')!)).toBe('geheim-code')
    expect(host.innerHTML).not.toContain('geheim-code')
    expect(env.calls).toEqual([]) // Berechtigung nie ohne Tipp auf „einschalten“
    await click('Push einschalten')
    expect(host.textContent).toContain('Push ist eingeschaltet')
    await click('Test-Push senden')
    expect(env.calls).toContain('POST /test')
    await click('Push ausschalten')
    expect(env.calls).toContain('DELETE /state')
    expect(button('Push einschalten')).toBeDefined()
  })
  it('bietet nach erloschenem Test-Push sofort das erneute Einschalten an', async () => {
    const env = stubPush()
    await open()
    await enterCode('geheim-code')
    await click('Push einschalten')
    env.state.status = 410
    await click('Test-Push senden')
    expect(button('Push erneut einschalten')).toBeDefined()
    env.state.status = 204
    await click('Push erneut einschalten')
    expect(button('Push erneut einschalten')).toBeUndefined()
  })
  it('speichert keinen Code mit unsichtbarem Zeichen', async () => {
    stubPush()
    await open()
    await enterCode('geheim\u200Bcode')
    expect(localStorage.getItem('laufevents.pairing')).toBeNull()
    expect(host.textContent).toContain('ungültige Zeichen')
  })
  it('gleicht beim Öffnen ab und zeigt Fehler auf jeder Ansicht', async () => {
    const env = stubPush()
    localStorage.setItem('laufevents.pairing', '"geheim-code"')
    localStorage.setItem('laufevents.push', '"on"')
    await env.pushManager.subscribe({})
    env.state.offline = true
    location.hash = ''
    await open()
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('nicht erreichbar')
  })
  it('überträgt geänderte Favoriten verzögert', async () => {
    const env = stubPush()
    await open()
    await enterCode('geheim-code')
    await click('Push einschalten')
    env.calls.length = 0
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) =>
      url.endsWith('events.json') ? Response.json(fixture) : env.server(url, init)))
    await act(async () => {
      location.hash = '#/lauf/offen'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    })
    env.calls.length = 0
    const star = [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.includes('Favorit'))!
    await act(async () => star.click())
    await act(async () => { await vi.advanceTimersByTimeAsync(500) })
    expect(env.calls).toEqual([])
    await act(async () => { await vi.advanceTimersByTimeAsync(2000) })
    expect(env.calls).toEqual(['GET /state', 'PUT /state'])
  })
  it('folgt dem Sprung aus einer Mitteilung', async () => {
    stubPush()
    await open()
    await act(async () => {
      navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'navigate', hash: '#/lauf/offen' } }))
    })
    expect(location.hash).toBe('#/lauf/offen')
  })
})

describe('Einstellungen: Kalender', () => {
  const link = () => host.querySelector('a[href^="webcal:"]')?.getAttribute('href')
  it('schaltet ohne Push ein, zeigt das Abo und schaltet aus', async () => {
    const env = stubPush({ standalone: false })
    await open()
    await click('Kalender einschalten')
    expect(host.textContent).toContain('Es fehlt der Kopplungscode')
    expect(env.calls).toEqual([])
    await enterCode('geheim-code')
    await click('Kalender einschalten')
    expect(env.calls).toEqual(['PUT /calendar'])
    expect(link()).toBe('webcal://push.example.org/kalender/abc.ics')
    await click('Kalender ausschalten')
    expect(env.calls).toContain('DELETE /calendar')
    expect(link()).toBeUndefined()
  })
  it('gleicht beim Öffnen ab und meldet Fehler', async () => {
    const env = stubPush()
    localStorage.setItem('laufevents.pairing', '"geheim-code"')
    localStorage.setItem('laufevents.calendar', '"/kalender/abc.ics"')
    env.state.status = 500
    location.hash = ''
    await open()
    expect(env.calls).toEqual(['PUT /calendar'])
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Kalender nicht aktuell')
  })
})
