import RaceCard from '../components/RaceCard'
import type { AppData } from '../lib/appdata'
import { groupNow } from '../lib/data'

const GROUPS = [
  ['open', 'Anmeldung offen', 'Gerade ist keine Anmeldung offen.'],
  ['soon', 'Öffnet bald', 'In den nächsten 60 Tagen öffnet nichts.'],
  ['drawing', 'Wird ausgelost', 'Gerade läuft keine Auslosung.'],
] as const

export default function Now({ data }: { data: AppData }) {
  const groups = groupNow(data.file, data.hidden, data.now)
  return (
    <>
      <h1>Jetzt</h1>
      {GROUPS.map(([key, title, empty]) => (
        <section key={key}>
          <h2>{title}</h2>
          {groups[key].length === 0 && <p className="muted">{empty}</p>}
          {groups[key].map((e) => <RaceCard key={e.edition.id} race={e.race} edition={e.edition} data={data} showPhase={false} />)}
        </section>
      ))}
    </>
  )
}
