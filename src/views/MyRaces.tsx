import CompactCard from '../components/CompactCard'
import RaceCard from '../components/RaceCard'
import type { AppData } from '../lib/appdata'
import { cardEditions, momentTime } from '../lib/data'

const GROUPS = [['accepted', 'Platz'], ['applied', 'Beworben'], ['rejected', 'Absage']] as const

export default function MyRaces({ data }: { data: AppData }) {
  const { file, user, now } = data
  const mine = GROUPS.map(([status, title]) => ({
    status,
    title,
    entries: file.editions
      .flatMap((edition) => {
        const race = file.races.find((r) => r.id === edition.raceId)
        return race && user.status[edition.id] === status ? [{ race, edition }] : []
      })
      .sort((a, b) => (a.edition.raceDay?.value ?? '9').localeCompare(b.edition.raceDay?.value ?? '9')),
  })).filter((g) => g.entries.length)

  // Favoriten nach ihrem nächsten Termin; auch der einer geschätzten Folgeausgabe zählt.
  const favorites = file.races
    .filter((race) => user.favorites.includes(race.id))
    .map((race) => ({ race, ...cardEditions(file.editions, race, now) }))
    .map((e) => ({ ...e, at: Math.min(momentTime(e.edition, e.race, now), momentTime(e.followUp, e.race, now)) }))
    .sort((a, b) => a.at - b.at || a.race.name.localeCompare(b.race.name, 'de'))

  return (
    <>
      <h1>Meine</h1>
      <h2>Meine Läufe</h2>
      {mine.length === 0 && (
        <p className="muted">Noch nichts markiert. Öffne einen Lauf und wähle „Beworben“, „Platz“ oder „Absage“.</p>
      )}
      {mine.map((g) => (
        <section key={g.status}>
          <h3 className="group">{g.title}</h3>
          {g.entries.map((e) => <RaceCard key={e.edition.id} race={e.race} edition={e.edition} data={data} />)}
        </section>
      ))}
      <h2>Favoriten</h2>
      {favorites.length === 0 && <p className="muted">Noch keine Favoriten. Tippe bei einem Lauf auf den Stern.</p>}
      {favorites.map((e) => (
        <CompactCard key={e.race.id} race={e.race} edition={e.edition} followUp={e.followUp} data={data} />
      ))}
    </>
  )
}
