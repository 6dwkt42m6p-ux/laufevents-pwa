// @vitest-environment node
import { readFileSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import { run } from '../../collector/main'
import { LAUFMIX_URL } from '../../collector/sources/laufmix'
import { RUNDIDA_URL } from '../../collector/sources/rundida'
import type { EventsFile } from '../../shared/types'

const fixture = (name: string) => readFileSync(new URL(`../fixtures/${name}.html`, import.meta.url), 'utf8')
// Sonst erscheinen die ::warning::-Zeilen der Testdaten als echte Hinweise im Actions-Lauf.
beforeEach(() => void vi.spyOn(console, 'log').mockImplementation(() => {}))
const NOW = new Date('2026-12-22T04:17:00Z')

async function collect(fetchText: (url: string) => Promise<string>, previous: EventsFile | null = null) {
  const written = new Map<string, string>()
  await run({ fetchText, now: NOW, readPrevious: () => previous, write: (name, body) => void written.set(name, body) })
  const file = JSON.parse(written.get('events.json')!) as EventsFile
  return { written, file }
}
const onlyLists = async (url: string) => {
  if (url === LAUFMIX_URL) return fixture('laufmix')
  if (url === RUNDIDA_URL) return fixture('rundida')
  throw new Error('Status 503')
}

test('schreibt Daten, Kalender und Vorschläge; eine ausgefallene Quelle stoppt nichts', async () => {
  const fetchText = vi.fn(onlyLists)
  const { written, file } = await collect(fetchText)
  expect([...written.keys()].sort()).toEqual(['events.json', 'laufevents.ics', 'suggestions.json'])
  expect(file.sources.find((s) => s.url === LAUFMIX_URL)).toMatchObject({ id: 'laufmix', ok: true, checkedAt: NOW.toISOString() })
  expect(file.sources.some((s) => !s.ok && s.error === 'Status 503')).toBe(true)
  const urls = fetchText.mock.calls.map(([url]) => url)
  expect(new Set(urls).size).toBe(urls.length) // jede Seite höchstens einmal
  expect(new Set(file.sources.map((s) => s.id)).size).toBe(file.sources.length)
  expect(file.editions.find((e) => e.id === 'newyork-marathon-2027')?.opens?.value).toBe('2027-02-03')
})

test('eine Seite ohne Regeltreffer gilt als Fehler und markiert die Felder zur Prüfung', async () => {
  const { file } = await collect(async (url) => (url.includes('laufmix') || url.includes('rundida') ? onlyLists(url) : '<p>umgebaut</p>'))
  const rules = file.sources.filter((s) => s.id.startsWith('official-'))
  expect(rules.length).toBeGreaterThan(0)
  expect(rules.every((s) => !s.ok)).toBe(true)
  const valencia = file.editions.find((e) => e.id === 'valencia-marathon-2027')!
  expect(valencia.needsReview).toEqual(['closes', 'draw', 'opens', 'paymentDue'])
  expect(valencia.opens?.value).toBe('2026-12-15T11:00:00+01:00')
})

test('Regel ohne Treffer und nicht erreichbare Seite werden unterschieden und als Warnung ausgegeben', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const valencia = 'valenciaciudaddelrunning.com/en/marathon/'
  const { file } = await collect(async (url) => {
    if (url.includes(valencia)) return '<p>umgebaut</p>'
    if (url === LAUFMIX_URL || url === RUNDIDA_URL) return onlyLists(url)
    throw new Error('Status 503\n::error::fremd')
  })
  expect(file.sources.find((s) => s.url.includes(valencia))).toMatchObject({ ok: false, reachable: true })
  expect(file.sources.filter((s) => s.reachable)).toHaveLength(1)
  const lines = log.mock.calls.map(([line]) => String(line))
  expect(lines.some((l) => l.startsWith('::warning::official-valencia-marathon: Regel ohne Treffer'))).toBe(true)
  expect(lines.some((l) => l.includes('Status 503'))).toBe(true)
  expect(lines.filter((l) => l.startsWith('::warning::')).every((l) => !l.includes('\n'))).toBe(true)
  log.mockRestore()
})

test('alle Quellen ausgefallen: Fehler, nichts geschrieben', async () => {
  const write = vi.fn()
  const fail = async () => { throw new Error('offline') }
  await expect(run({ fetchText: fail, now: NOW, readPrevious: () => null, write })).rejects.toThrow()
  expect(write).not.toHaveBeenCalled()
})

test('die Reihenfolge der Ergebnisse hängt nicht davon ab, welche Quelle zuerst antwortet', async () => {
  const delayed = (slow: string) => async (url: string) => {
    if (url === slow) await new Promise((resolve) => setTimeout(resolve, 20))
    return onlyLists(url)
  }
  const a = await collect(delayed(LAUFMIX_URL))
  const b = await collect(delayed(RUNDIDA_URL))
  for (const name of ['events.json', 'suggestions.json']) expect(a.written.get(name)).toBe(b.written.get(name))
})
