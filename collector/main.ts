/** Ablauf des Sammlers: Quellen lesen, zusammenführen, public/data schreiben (`npm run collect`). */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { Edition, EventsFile, SourceStatus } from '../shared/types'
import { editions, races } from './catalog'
import { toIcs } from './ics'
import { buildFile } from './merge'
import { getText } from './sources/http'
import { LAUFMIX_URL, parseLaufmix } from './sources/laufmix'
import type { Found } from './sources/match'
import { applyRule, officialRules, type OfficialRule } from './sources/official'
import { parseRundida, RUNDIDA_URL } from './sources/rundida'

interface Source { id: string; url: string; read(html: string): void }

/** Die Seite kam an, aber mindestens eine Regel fand nichts. */
class RuleMiss extends Error {}

export async function run(deps: {
  fetchText: typeof getText; now: Date; readPrevious(): EventsFile | null; write(name: string, body: string): void
}): Promise<void> {
  const checkedAt = deps.now.toISOString()
  // Je Liste getrennt, damit die Reihenfolge nicht davon abhängt, welche Seite zuerst antwortet.
  const lists: Record<'laufmix' | 'rundida', Found[]> = { laufmix: [], rundida: [] }
  const fromRules: Edition[] = []

  const applyRules = (rules: OfficialRule[], html: string) => {
    const missed: string[] = []
    for (const rule of rules) {
      const value = applyRule(rule, html)
      const base = { id: `${rule.raceId}-${rule.year}`, raceId: rule.raceId, year: rule.year }
      if (value === null) {
        missed.push(rule.field)
        fromRules.push({ ...base, needsReview: [rule.field] })
      } else {
        fromRules.push({ ...base, [rule.field]: { value, source: rule.url, level: 'official', checkedAt } })
      }
    }
    if (missed.length) throw new RuleMiss(`Regel ohne Treffer: ${missed.join(', ')}`)
  }

  const pages = new Map<string, OfficialRule[]>()
  for (const rule of officialRules) pages.set(rule.url, [...(pages.get(rule.url) ?? []), rule])
  const sources: Source[] = [
    { id: 'laufmix', url: LAUFMIX_URL, read: (html) => void (lists.laufmix = parseLaufmix(html, races, checkedAt)) },
    { id: 'rundida', url: RUNDIDA_URL, read: (html) => void (lists.rundida = parseRundida(html, races, checkedAt)) },
    ...[...pages].map(([url, rules]) => ({ id: `official-${rules[0].raceId}`, url, read: (html: string) => applyRules(rules, html) })),
  ]

  const status: SourceStatus[] = await Promise.all(sources.map(async ({ id, url, read }) => {
    try {
      read(await deps.fetchText(url))
      return { id, url, ok: true, checkedAt }
    } catch (error) {
      // Eine Zeile: sonst könnte fremder Text weitere Workflow-Befehle einschleusen.
      const message = (error instanceof Error ? error.message : String(error)).replace(/[\r\n]+/g, ' ').slice(0, 200)
      console.log(`::warning::${id}: ${message}`)
      return { id, url, ok: false, checkedAt, error: message, ...(error instanceof RuleMiss && { reachable: true }) }
    }
  }))
  if (status.every((s) => !s.ok)) throw new Error('Alle Quellen ausgefallen, nichts geschrieben')

  const { file, suggestions } = buildFile({
    races, catalog: [...editions, ...fromRules], previous: deps.readPrevious(), found: [...lists.laufmix, ...lists.rundida], sources: status, now: deps.now,
  })
  deps.write('events.json', `${JSON.stringify(file, null, 1)}\n`)
  deps.write('laufevents.ics', toIcs(file))
  deps.write('suggestions.json', `${JSON.stringify(suggestions, null, 1)}\n`)
}

async function cli() {
  const dir = new URL('../public/data/', import.meta.url)
  await run({
    fetchText: getText,
    now: new Date(),
    readPrevious() {
      try {
        return JSON.parse(readFileSync(new URL('events.json', dir), 'utf8')) as EventsFile
      } catch (error) {
        // Nur „gibt es noch nicht“ ist harmlos; eine defekte Datei darf nicht still überschrieben werden.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
      }
    },
    write(name, body) {
      mkdirSync(dir, { recursive: true })
      const tmp = new URL(`${name}.tmp`, dir)
      writeFileSync(tmp, body)
      renameSync(tmp, new URL(name, dir))
      console.log(`geschrieben: public/data/${name}`)
    },
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await cli()
