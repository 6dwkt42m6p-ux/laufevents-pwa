import { phase } from '../../shared/status'
import RaceCard from '../components/RaceCard'
import type { AppData } from '../lib/appdata'
import { shownEdition } from '../lib/data'
import { PHASE_LABEL, countryName, distanceLabel } from '../lib/format'

export interface Filters { distance: string; country: string; month: string; status: string; showHidden: boolean }

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']

interface Props { data: AppData; filters: Filters; onFilter: (f: Filters) => void }

export default function AllRaces({ data, filters, onFilter }: Props) {
  const { file, hidden, now } = data
  const select = (key: 'distance' | 'country' | 'month' | 'status', label: string, options: [string, string][]) => (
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
    .map((race) => ({ race, edition: shownEdition(file.editions, race, now) }))
    .filter(({ race, edition }) =>
      (filters.showHidden || !hidden.includes(race.id)) &&
      (!filters.distance || race.distance === filters.distance) &&
      (!filters.country || race.country === filters.country) &&
      (!filters.month || edition?.raceDay?.value.slice(5, 7) === filters.month) &&
      (!filters.status || (edition ? phase(edition, race, now) : 'unknown') === filters.status))
    .sort((a, b) => (a.edition?.raceDay?.value ?? '9').localeCompare(b.edition?.raceDay?.value ?? '9'))

  return (
    <>
      <h1>Alle Läufe</h1>
      <div className="filters">
        {select('distance', 'Distanz', ['HM', 'M'].map((d) => [d, distanceLabel(d)]))}
        {select('country', 'Land', countries)}
        {select('month', 'Monat', MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]))}
        {select('status', 'Status', Object.entries(PHASE_LABEL))}
      </div>
      {hidden.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={filters.showHidden}
            onChange={(e) => onFilter({ ...filters, showHidden: e.target.checked })} />
          Ausgeblendete zeigen ({hidden.length})
        </label>
      )}
      {entries.length === 0 && <p className="muted">Kein Lauf passt zu diesem Filter.</p>}
      {entries.map(({ race, edition }) => <RaceCard key={race.id} race={race} edition={edition} data={data} />)}
    </>
  )
}
