import RaceCard from '../components/RaceCard'
import type { AppData } from '../lib/appdata'

const GROUPS = [['accepted', 'Platz'], ['applied', 'Beworben'], ['rejected', 'Absage']] as const

export default function MyRaces({ data }: { data: AppData }) {
  const { file, user } = data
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

  return (
    <>
      <h1>Meine Läufe</h1>
      {mine.length === 0 && (
        <p className="muted">Noch nichts markiert. Öffne einen Lauf und wähle „Beworben“, „Platz“ oder „Absage“.</p>
      )}
      {mine.map((g) => (
        <section key={g.status}>
          <h2>{g.title}</h2>
          {g.entries.map((e) => <RaceCard key={e.edition.id} race={e.race} edition={e.edition} data={data} />)}
        </section>
      ))}
    </>
  )
}
