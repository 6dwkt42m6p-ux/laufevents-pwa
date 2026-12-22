import { describe, expect, it, vi } from 'vitest'
import { onNotificationClick, toNotification } from '../../src/lib/notify'

const scope = 'https://example.org/laufevents-pwa/'

describe('toNotification', () => {
  it('übernimmt Titel, Text, tag und Lauf', () => {
    expect(toNotification('{"title":"T","body":"B","tag":"k","raceId":"offen"}')).toEqual(
      { title: 'T', options: { body: 'B', tag: 'k', data: { raceId: 'offen' }, icon: 'icons/icon-192.png' } })
  })
  it.each([undefined, '', 'kein json', 'null', '{}', '[1]'])('zeigt auch bei %s eine Mitteilung', (data) => {
    const { title, options } = toNotification(data)
    expect(title).toBe('Laufevents')
    expect(options.body).toBeTruthy()
  })
})

describe('onNotificationClick', () => {
  const clients = (urls: string[]) => {
    const windows = urls.map((url) => ({ url, focus: vi.fn(async () => {}), postMessage: vi.fn() }))
    return { windows, matchAll: vi.fn(async () => windows), openWindow: vi.fn(async () => {}) }
  }
  it('fokussiert die offene App und navigiert dorthin', async () => {
    const c = clients(['https://example.org/anderes/', `${scope}#/alle`])
    await onNotificationClick(c, scope, { raceId: 'offen' })
    expect(c.windows[1].focus).toHaveBeenCalled()
    expect(c.windows[1].postMessage).toHaveBeenCalledWith({ type: 'navigate', hash: '#/lauf/offen' })
    expect(c.openWindow).not.toHaveBeenCalled()
  })
  it('navigiert und versucht openWindow, wenn focus() scheitert', async () => {
    const c = clients([`${scope}#/alle`])
    c.windows[0].focus.mockRejectedValueOnce(new Error('kein Fokus'))
    c.openWindow.mockRejectedValueOnce(new Error('keine Aktivierung'))
    await onNotificationClick(c, scope, { raceId: 'offen' })
    expect(c.windows[0].postMessage).toHaveBeenCalledWith({ type: 'navigate', hash: '#/lauf/offen' })
    expect(c.openWindow).toHaveBeenCalledWith(`${scope}#/lauf/offen`)
  })
  it('öffnet sonst ein Fenster', async () => {
    const c = clients(['https://example.org/anderes/'])
    await onNotificationClick(c, scope, { raceId: 'a b' })
    expect(c.openWindow).toHaveBeenCalledWith(`${scope}#/lauf/a%20b`)
  })
  it('führt ohne Lauf in die Einstellungen', async () => {
    const c = clients([])
    await onNotificationClick(c, scope, undefined)
    expect(c.openWindow).toHaveBeenCalledWith(`${scope}#/einstellungen`)
  })
})
