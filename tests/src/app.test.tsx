import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import fixture from '../fixtures/events.json'
import real from '../../public/data/events.json'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root
let host: HTMLDivElement

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T10:00:00+01:00') })
  localStorage.clear()
  location.hash = ''
  window.scrollTo = () => {}
  host = document.body.appendChild(document.createElement('div'))
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.useRealTimers() })

async function open(hash: string, body: unknown = fixture, status = 200) {
  location.hash = hash
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
  root = createRoot(host)
  await act(async () => root.render(<App />))
  await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
}
const button = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label) || b.getAttribute('aria-label')?.includes(label))!
const click = (label: string) => act(async () => button(label).click())

describe('App', () => {
  it('zeigt bei fehlender Datei einen Leerzustand', async () => {
    await open('', '', 404)
    expect(host.textContent).toContain('Noch keine Laufdaten')
  })
  it('zeigt die Gruppen der Ansicht Jetzt', async () => {
    await open('')
    expect(host.textContent).toContain('Anmeldung offen')
    expect(host.textContent).toContain('Beispielstadt Marathon')
    expect(host.textContent).toContain('99\u00a0€')
    expect(host.textContent).not.toContain('Testingen')
  })
  it('zeigt unbekannte Termine unter Alle Läufe', async () => {
    await open('#/alle')
    expect(host.textContent).toContain('Testingen Marathon')
    expect(host.textContent).toContain('Termin noch nicht bekannt')
  })
  it('speichert Stern und Status im Laufdetail und warnt vor Konflikten', async () => {
    localStorage.setItem('laufevents.user', '{"favorites":[],"status":{"los-2027":"applied"}}')
    await open('#/lauf/offen')
    expect(host.textContent).toContain('7 Tage')
    await click('Favorit')
    await click('Beworben')
    expect(JSON.parse(localStorage.getItem('laufevents.user')!)).toEqual(
      { favorites: ['offen'], status: { 'los-2027': 'applied', 'offen-2027': 'applied' } })
  })
  const cards = () => [...host.querySelectorAll('article.card')]
  const card = (name: string) => cards().find((c) => c.querySelector('h3')?.textContent === name)!
  const headings = (tag: string) => [...host.querySelectorAll(tag)].map((h) => h.textContent)

  it('kennzeichnet in Karten nur Abweichungen, „offiziell“ steht bei den Quellen im Detail', async () => {
    await open('')
    expect(host.textContent).not.toContain('offiziell')
    act(() => root.unmount())
    await open('#/lauf/offen')
    expect(host.textContent).toContain('offiziell')
  })
  it('zeigt je Lauf genau eine Karte, auch ohne Ausgabe und mit zwei Ausgaben', async () => {
    await open('#/alle', real)
    expect(cards()).toHaveLength(real.races.length)
    expect(card('München Marathon').textContent).toContain('Termin noch nicht bekannt')
    expect(card('Berliner Halbmarathon').textContent).toContain('2028: Bewerbung ca. ab 01.04.2027')
    expect(card('Frankfurt Marathon').textContent).toContain('steigt mit der Teilnehmerzahl')
    expect(host.textContent).not.toContain('offiziell')
  })
  it('listet im Detail alle Ausgaben und kennzeichnet abgelaufene Preisstufen', async () => {
    await open('#/lauf/hamburg-halbmarathon', real)
    expect(host.textContent).toContain('(abgelaufen)')
    act(() => root.unmount())
    await open('#/lauf/valencia-marathon', real)
    expect(headings('h2')).toEqual(expect.arrayContaining(['Ausgabe 2027', 'Ausgabe 2028']))
    expect(host.textContent).toContain('ca. So 03.12.2028')
  })
  it('trennt unter Meine die Läufe mit Status von den Favoriten', async () => {
    localStorage.setItem('laufevents.user',
      '{"favorites":["muenchen-marathon","valencia-marathon"],"status":{"wien-marathon-2027":"accepted"}}')
    await open('#/meine', real)
    expect(headings('h2')).toEqual(['Meine Läufe', 'Favoriten'])
    expect(cards().map((c) => c.querySelector('h3')!.textContent))
      .toEqual(['Vienna City Marathon', 'Valencia Marathon', 'München Marathon'])
    expect(card('Valencia Marathon').textContent).toContain('Auslosung')
  })
  it('zeichnet die Tab-Symbole als SVG', async () => {
    await open('')
    expect(host.querySelectorAll('.tabs svg')).toHaveLength(4)
  })
  it('rendert nur https-Links mit noopener', async () => {
    const bad = structuredClone(fixture)
    bad.races[0].url = 'javascript:alert(1)'
    await open('#/lauf/offen', bad)
    const links = [...host.querySelectorAll('a')].map((a) => a.getAttribute('href')!)
    expect(links.filter((h) => !h.startsWith('#') && !h.startsWith('https://'))).toEqual([])
    for (const a of host.querySelectorAll('a[href^="https://"]')) expect(a.getAttribute('rel')).toContain('noopener')
  })
  it('kommt mit unbekanntem Lauf zurecht', async () => {
    await open('#/lauf/gibtsnicht')
    expect(host.textContent).toContain('Lauf nicht gefunden')
  })
  it('sagt im Detail, wenn es für den Anmeldestart keine Erinnerung geben kann', async () => {
    const note = 'keine Erinnerung an den Anmeldestart'
    await open('#/lauf/wien-halbmarathon', real)
    expect(host.textContent).toContain(note)
    act(() => root.unmount())
    await open('#/lauf/frankfurt-marathon', real)
    expect(host.textContent).not.toContain(note)
  })
  it('unterscheidet eine nicht erreichbare Quelle von einer ohne Regeltreffer', async () => {
    const source = { url: 'https://example.org', ok: false, checkedAt: '2026-12-22T04:17:00Z' }
    await open('#/einstellungen', { ...fixture, sources: [{ ...source, id: 'weg' }, { ...source, id: 'umgebaut', reachable: true }] })
    expect(host.textContent).toContain('Nicht erreichbar: weg')
    expect(host.textContent).toContain('Seite erreichbar, Angaben nicht erkannt: umgebaut')
    expect(host.textContent).not.toContain('Nicht erreichbar: weg, umgebaut')
  })
  it('fragt vor dem Ersetzen vorhandener Daten nach', async () => {
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    localStorage.setItem('laufevents.user', JSON.stringify({ favorites: ['a'], status: {} }))
    await open('#/einstellungen', fixture)
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!
    const backup = JSON.stringify({ version: 1, user: { favorites: ['b'], status: {} } })
    const load = () => act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [new File([backup], 's.json')] })
      input.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise((r) => setTimeout(r, 20))
    })
    await load()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem('laufevents.user')).toContain('"a"')
    confirm.mockReturnValue(true)
    await load()
    expect(localStorage.getItem('laufevents.user')).toContain('"b"')
  })
  it('nennt bei London beide Lauftage, im Detail und in der Karte', async () => {
    const note = 'Zwei Lauftage: Sa 24.04. und So 25.04.2027'
    await open('#/lauf/london-marathon', real)
    expect(host.textContent).toContain(note)
    act(() => root.unmount())
    await open('#/alle', real)
    expect(host.textContent).toContain(note)
  })
  it('zeigt im Detail Strecke und Höhenprofil und lässt es mit Pfeiltasten abtasten', async () => {
    await open('#/lauf/boston-marathon', real)
    expect(headings('h2')).toContain('Strecke')
    expect(host.textContent).toContain('Heartbreak Hill')
    const slider = host.querySelector('[role="slider"]')!
    const press = (key: string) => act(async () => { slider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
    await press('End')
    expect(host.querySelector('.profile-readout')!.textContent).toMatch(/^km 42,2 · ca\. \d+ m$/)
    await press('Home')
    expect(host.querySelector('.profile-readout')!.textContent).toMatch(/^km 0,0 · ca\. \d+ m$/)
  })
  it('warnt, wenn das Profil nicht zur nächsten Ausgabe passt, und kommt ohne Profil aus', async () => {
    await open('#/lauf/paris-marathon', real)
    expect(host.querySelector('.notice')!.textContent).toContain('alte Strecke von 2026')
    act(() => root.unmount())
    await open('#/lauf/lissabon-halbmarathon', real)
    expect(headings('h2')).toContain('Strecke')
    expect(host.querySelector('.profile')).toBeNull()
  })
  it('ordnet Alle Läufe nach Monaten und filtert nach Distanz', async () => {
    await open('#/alle', real)
    expect(headings('h2')).toContain('April 2027')
    await click('Halbmarathon')
    expect(cards()).toHaveLength(real.races.filter((r) => r.distance === 'HM').length)
  })
  it('sagt in den Einstellungen ehrlich, dass Push noch fehlt, und bietet den Kalender an', async () => {
    await open('#/einstellungen', '', 404)
    expect(host.textContent).toContain('noch nicht verfügbar')
    expect(host.querySelector('a[href^="webcal://"]')?.getAttribute('href')).toMatch(/\/data\/laufevents\.ics$/)
  })
  it('merkt sich die Häkchen der Anmeldehilfe', async () => {
    const body = { ...fixture, races: fixture.races.map((r) => ({ ...r, checklist: ['Konto anlegen'] })) }
    await open('#/lauf/offen', body)
    const box = () => host.querySelector<HTMLInputElement>('.checklist input')!
    await act(async () => box().click())
    act(() => root.unmount())
    await open('#/lauf/offen', body)
    expect(box().checked).toBe(true)
  })
  it('bietet nur bestätigte, künftige Termine einzeln für den Kalender an', async () => {
    vi.stubEnv('VITE_PUSH_URL', 'https://push.example.org')
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'x')
    const links = () => [...host.querySelectorAll('a[href*="/termin/"]')].map((a) => a.getAttribute('href'))
    await open('#/lauf/bald')
    expect(links()).toContain('https://push.example.org/termin/bald-2027/opens.ics')
    act(() => root.unmount())
    await open('#/lauf/lang')
    expect(links()).toEqual([])
    vi.unstubAllEnvs()
  })
})
