import { useEffect, useState } from 'react'
import type { EventsFile } from '../shared/types'
import TabBar from './components/TabBar'
import type { AppData } from './lib/appdata'
import { isStale, loadEvents, parseRoute } from './lib/data'
import { loadHidden, loadUser, saveHidden, saveUser } from './lib/storage'
import AllRaces, { type Filters } from './views/AllRaces'
import MyRaces from './views/MyRaces'
import Now from './views/Now'
import RaceDetail from './views/RaceDetail'
import Settings from './views/Settings'

// ?demo lädt im Dev-Server die Beispieldaten; im Produktionsbuild fällt der Zweig weg.
const DATA_URL = import.meta.env.DEV && location.search.includes('demo')
  ? `${import.meta.env.BASE_URL}tests/fixtures/events.json`
  : `${import.meta.env.BASE_URL}data/events.json`

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

export default function App() {
  const [hash, setHash] = useState(location.hash)
  const [lastTab, setLastTab] = useState('#/')
  const [file, setFile] = useState<EventsFile | null>()
  const [user, setUser] = useState(loadUser)
  const [hidden, setHidden] = useState(loadHidden)
  const [now, setNow] = useState(() => new Date())
  const [saveFailed, setSaveFailed] = useState(false)
  const [filters, setFilters] = useState<Filters>({ distance: '', country: '', month: '', status: '', showHidden: false })
  const route = parseRoute(hash)

  useEffect(() => {
    const onHash = () => {
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    // Ein gescheiterter Abruf ersetzt nie den Stand, den wir schon haben.
    const load = () => loadEvents(DATA_URL).then((next) => setFile((old) => next ?? old ?? null))
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      setNow(new Date())
      load()
    }
    load()
    const timer = setInterval(() => setNow(new Date()), 60_000)
    window.addEventListener('hashchange', onHash)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', onHash)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (route.view !== 'race') {
    const current = hash || '#/'
    if (current !== lastTab) setLastTab(current)
  }

  const data: AppData | null = file ? {
    file, user, hidden, now,
    toggleFavorite: (id) => {
      const next = { ...user, favorites: toggle(user.favorites, id) }
      setUser(next)
      setSaveFailed(!saveUser(next))
    },
    setStatus: (editionId, status) => {
      const rest = { ...user.status }
      delete rest[editionId]
      const next = { ...user, status: status ? { ...rest, [editionId]: status } : rest }
      setUser(next)
      setSaveFailed(!saveUser(next))
    },
    toggleHidden: (id) => {
      const next = toggle(hidden, id)
      setHidden(next)
      setSaveFailed(!saveHidden(next))
    },
  } : null

  const view = () => {
    if (route.view === 'settings') {
      return <Settings file={file ?? null} onImport={() => { setUser(loadUser()); setHidden(loadHidden()) }} />
    }
    if (file === undefined) return <p className="muted">Lädt …</p>
    if (!data || !data.file.races.length) {
      return (
        <div className="empty">
          <h1>Noch keine Laufdaten</h1>
          <p>Die Daten ließen sich nicht laden. Prüfe deine Verbindung und versuche es später noch einmal.</p>
          <button type="button" onClick={() => location.reload()}>Neu laden</button>
        </div>
      )
    }
    if (route.view === 'race') return <RaceDetail raceId={route.raceId} data={data} back={lastTab} />
    if (route.view === 'all') return <AllRaces data={data} filters={filters} onFilter={setFilters} />
    if (route.view === 'mine') return <MyRaces data={data} />
    return <Now data={data} />
  }

  return (
    <>
      <main>
        {file && isStale(file, now) && <p className="warning">⚠ Die Daten sind älter als 48 Stunden.</p>}
        {saveFailed && <p className="warning" role="alert">⚠ Speichern auf diesem Gerät nicht möglich.</p>}
        {view()}
      </main>
      <TabBar active={route.view === 'race' ? parseRoute(lastTab).view : route.view} />
    </>
  )
}
