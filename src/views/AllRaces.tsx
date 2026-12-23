import { phase } from '../../shared/status'
import RaceCard from '../components/RaceCard'
import type { AppData } from '../lib/appdata'
import { cardEditions } from '../lib/data'
import { PHASE_LABEL, countryName, monthYear } from '../lib/format'

export interface Filters { distance: string; country: string; month: string; status: string; showHidden: boolean }

const DISTANCES = [['', 'Alle'], ['HM', 'Halbmarathon'], ['M', 'Marathon']] as const
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

interface Props { data: AppData; filters: Filters; onFilter: (f: Filters) => void }

export default function AllRaces({ data, filters, onFilter }: Props) {
  const { file, hidden, now } = data
  const select = (key: 'country' | 'month' | 'status', label: string, options: [string, string][]) => (
    <label className="field">
      {label}
      <select value={filters[key]} onChange={(e) => onFilter({ ...filters, [key]: e.target.value })}>
        <option value="">Alle</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  )
  const countries = [...new Set(file.races.map((r) => r.country))]
    .map((c): [string, string] => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1], 'de'))

  const entries = file.races
    .map((race) => ({ race, ...cardEditions(file.editions, race, now) }))
    .filter(({ race, edition }) =>
      (filters.showHidden || !hidden.includes(race.id)) &&
      (!filters.distance || race.distance === filters.distance) &&
      (!filters.country || race.country === filters.country) &&
      (!filters.month || edition?.raceDay?.value.slice(5, 7) === filters.month) &&
      (!filters.status || (edition ? phase(edition, race, now) : 'unknown') === filters.status))
    .sort((a, b) => (a.edition?.raceDay?.value ?? '9').localeCompare(b.edition?.raceDay?.value ?? '9'))

  const months = new Map<string, typeof entries>()
  for (const entry of entries) {
    const day = entry.edition?.raceDay?.value
    const title = day ? monthYear(day) : 'Termin offen'
    months.set(title, [...(months.get(title) ?? []), entry])
  }
  const active = [filters.country, filters.month, filters.status].filter(Boolean).length

  return (
    <>
      <h1>Alle Läufe</h1>
      <div className="segmented segmented-3" role="group" aria-label="Distanz">
        {DISTANCES.map(([value, label]) => (
          <button key={label} type="button" aria-pressed={filters.distance === value}
            onClick={() => onFilter({ ...filters, distance: value })}>
            {label}
          </button>
        ))}
      </div>
      <details className="more">
        <summary>Land, Monat, Status{active > 0 && ` (${active} aktiv)`}</summary>
        <div className="filters">
          {select('country', 'Land', countries)}
          {select('month', 'Monat', MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]))}
          {select('status', 'Status', Object.entries(PHASE_LABEL))}
        </div>
      </details>
      {hidden.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={filters.showHidden}
            onChange={(e) => onFilter({ ...filters, showHidden: e.target.checked })} />
          Ausgeblendete zeigen ({hidden.length})
        </label>
      )}
      {entries.length === 0 && <p className="muted">Kein Lauf passt zu diesem Filter.</p>}
      {[...months].map(([title, list]) => (
        <section key={title}>
          <h2>{title}</h2>
          {list.map((e) => <RaceCard key={e.race.id} {...e} data={data} />)}
        </section>
      ))}
    </>
  )
}
