import { beforeEach, describe, expect, it } from 'vitest'
import { exportData, importData, loadHidden, loadPairing, loadProfile, loadUser, saveHidden, saveProfile, saveUser } from '../../src/lib/storage'

beforeEach(() => localStorage.clear())
const emptyProfile = { name: '', birthDate: '', club: '', bestTime: '', emergencyContact: '', shirtSize: '' }
const profile = { ...emptyProfile, name: 'Erika Beispiel' }

describe('storage', () => {
  it('liefert ohne Daten Standardwerte', () => {
    expect(loadUser()).toEqual({ favorites: [], status: {} })
    expect(loadHidden()).toEqual([])
    expect(loadProfile()).toEqual(emptyProfile)
    expect(loadPairing()).toBe('')
  })
  it.each(['{kaputt', 'null', '5', '"x"', '[1]', '{"favorites":"a","status":[]}'])('liefert bei defektem Inhalt %s Standardwerte', (raw) => {
    for (const k of ['user', 'hidden', 'profile']) localStorage.setItem(`laufevents.${k}`, raw)
    expect(loadUser()).toEqual({ favorites: [], status: {} })
    expect(loadHidden()).toEqual([])
    expect(loadProfile()).toEqual(emptyProfile)
  })
  it('verwirft nur die defekten Einträge', () => {
    localStorage.setItem('laufevents.user', '{"favorites":["a",3],"status":{"x":"applied","y":"quatsch"}}')
    expect(loadUser()).toEqual({ favorites: ['a'], status: { x: 'applied' } })
  })
  it('exportiert persönliche Daten nur nach Auswahl und den Kopplungscode nie', () => {
    saveUser({ favorites: ['a'], status: {} })
    saveProfile(profile)
    localStorage.setItem('laufevents.pairing', 'geheimer-code')
    expect(exportData(false)).not.toContain('Erika')
    expect(JSON.parse(exportData(false))).not.toHaveProperty('profile')
    expect(exportData(true)).toContain('Erika')
    expect(exportData(true)).not.toContain('geheimer-code')
  })
  it('importiert den Export und lässt ohne profile die Anmeldedaten stehen', () => {
    saveUser({ favorites: ['a'], status: { 'a-2027': 'accepted' } })
    saveHidden(['b'])
    const file = exportData(false)
    localStorage.clear()
    saveProfile(profile)
    expect(importData(file)).toBe(true)
    expect(loadUser()).toEqual({ favorites: ['a'], status: { 'a-2027': 'accepted' } })
    expect(loadHidden()).toEqual(['b'])
    expect(loadProfile()).toEqual(profile)
  })
  it.each([
    'kaputt', '{}', '{"version":2}', '[]', '{"version":1,"user":{}}', '{"version":1,"user":{"favorites":[]}}',
    '{"version":1,"user":{"favorites":"a","status":{}}}',
  ])('lehnt %s ab und ändert nichts', (raw) => {
    saveUser({ favorites: ['a'], status: {} })
    expect(importData(raw)).toBe(false)
    expect(loadUser().favorites).toEqual(['a'])
  })
})
