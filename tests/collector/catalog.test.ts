// @vitest-environment node
import { expect, test } from 'vitest'
import { edition, editions, races } from '../../collector/catalog'
import { buildFile } from '../../collector/merge'
import type { Fact } from '../../shared/types'

const facts = editions.flatMap((e) =>
  Object.entries(e).filter(([, v]) => typeof v === 'object' && !Array.isArray(v)).map(([field, v]) => ({ e, field, fact: v as Fact<unknown> })))
const https = (url: string) => new URL(url).protocol === 'https:'

test('24 bis 32 Läufe mit eindeutigen, klein geschriebenen IDs', () => {
  expect(races.length).toBeGreaterThanOrEqual(24)
  expect(races.length).toBeLessThanOrEqual(32)
  const ids = races.map((r) => r.id)
  expect(new Set(ids).size).toBe(ids.length)
  for (const id of ids) expect(id).toMatch(/^[a-z-]+$/)
})

test('Zeitzonen und URLs sind gültig', () => {
  for (const r of races) {
    expect(() => new Intl.DateTimeFormat('de-DE', { timeZone: r.tz })).not.toThrow()
    expect(https(r.url), r.url).toBe(true)
    for (const a of r.alternatives) if (a.url) expect(https(a.url), a.url).toBe(true)
  }
})

test('jede Ausgabe gehört zu einem Lauf und hat ID raceId-Jahr', () => {
  const ids = new Set(races.map((r) => r.id))
  for (const e of editions) {
    expect(ids.has(e.raceId), e.id).toBe(true)
    expect(e.id).toBe(`${e.raceId}-${e.year}`)
    if (e.raceDay) expect(e.raceDay.value.slice(0, 4), e.id).toBe(String(e.year))
  }
  expect(new Set(editions.map((e) => e.id)).size).toBe(editions.length)
})

test('jeder Fakt ist offiziell, mit https-Quelle und Prüfdatum', () => {
  expect(facts.length).toBeGreaterThan(50)
  for (const { e, field, fact } of facts) {
    expect(https(fact.source), `${e.id} ${field}`).toBe(true)
    expect(fact.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}/)
    expect(fact.level).toBe('official')
  }
})

test('Zeitangaben: reines Datum oder Zeitpunkt mit Offset, nie Z', () => {
  const whens = facts.filter((f) => ['raceDay', 'opens', 'closes', 'draw', 'paymentDue'].includes(f.field)).map((f) => f.fact.value as string)
  for (const when of whens) expect(when).toMatch(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2})?$/)
})

test('soldOut ist flüchtig: im Katalog steht kein false', () => {
  for (const e of editions) expect(e.soldOut?.value, e.id).not.toBe(false)
})

test('ausverkaufte Läufe mit bekanntem Anmeldestart bekommen eine geschätzte Folgeausgabe', () => {
  const { file } = buildFile({ races, catalog: editions, previous: null, found: [], sources: [], now: new Date('2026-12-22T04:17:00Z') })
  for (const id of ['hamburg-marathon-2028', 'koeln-halbmarathon-2028', 'wien-marathon-2028']) {
    expect(file.editions.find((e) => e.id === id)?.opens?.level, id).toBe('estimated')
  }
})

test('ein eigenes Prüfdatum je Eintrag ist möglich (Handkorrektur)', () => {
  const e = edition('berlin-marathon', 2027, 'https://a.example', { opens: '2027-01-01' }, [
    ['https://a.example', { draw: '2027-02-01' }, '2027-01-05'],
  ])
  expect(e.opens?.checkedAt).toBe('2026-12-22')
  expect(e.draw?.checkedAt).toBe('2027-01-05')
})
