import { useState, type ChangeEvent } from 'react'
import { CopyField, ProfileForm } from '../components/CopyField'
import PushSection from '../components/PushSection'
import type { EventsFile } from '../../shared/types'
import { formatWhen } from '../lib/format'
import { exportData, hasOwnData, importData, isBackup } from '../lib/storage'

function Backup({ onImport }: { onImport: () => void }) {
  const [withProfile, setWithProfile] = useState(false)
  const [message, setMessage] = useState('')

  const save = () => {
    const url = URL.createObjectURL(new Blob([exportData(withProfile)], { type: 'application/json' }))
    const link = Object.assign(document.createElement('a'), { href: url, download: 'laufevents-sicherung.json' })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportData(withProfile))
      setMessage('Kopiert')
    } catch {
      setMessage('Kopieren ging nicht.')
    }
  }
  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    const text = await file.text()
    input.value = ''
    if (isBackup(text) && hasOwnData() && !window.confirm('Die Daten auf diesem Gerät durch die Sicherung ersetzen?')) {
      setMessage('Nicht eingelesen, alles bleibt wie es ist.')
      return
    }
    const ok = importData(text)
    setMessage(ok ? 'Sicherung eingelesen' : 'Diese Datei ist keine Laufevents-Sicherung.')
    if (ok) onImport()
  }

  return (
    <section className="card">
      <h2>Sicherung</h2>
      <p className="muted">Favoriten, Status und ausgeblendete Läufe.</p>
      <label className="check">
        <input type="checkbox" checked={withProfile} onChange={(e) => setWithProfile(e.target.checked)} />
        Persönliche Anmeldedaten mitsichern
      </label>
      <div className="row">
        <button type="button" onClick={save}>Datei speichern</button>
        <button type="button" onClick={copy}>Kopieren</button>
      </div>
      <label className="field">
        Sicherung einlesen (ersetzt den jetzigen Stand)
        <input type="file" accept="application/json,.json" onChange={load} />
      </label>
      <p role="status">{message}</p>
    </section>
  )
}

interface Props { file: EventsFile | null; pushError: string; onPushSynced: () => void; onImport: () => void }

export default function Settings({ file, pushError, onPushSynced, onImport }: Props) {
  const [version, setVersion] = useState(0)
  const calendar = new URL(`${import.meta.env.BASE_URL}data/laufevents.ics`, location.origin).href
  const failed = file?.sources.filter((s) => !s.ok) ?? []
  const problems = [
    ['Nicht erreichbar', failed.filter((s) => !s.reachable)],
    ['Seite erreichbar, Angaben nicht erkannt', failed.filter((s) => s.reachable)],
  ] as const
  return (
    <>
      <h1>Einstellungen</h1>
      <PushSection syncError={pushError} onSynced={onPushSynced} />
      <section className="card">
        <h2>Kalender-Abo</h2>
        <p className="muted">Alle Termine in deinem Kalender. Das iPhone zeigt bei Abos nicht immer Erinnerungen an.</p>
        <a className="button primary" href={calendar.replace(/^https?:/, 'webcal:')}>Im Kalender abonnieren</a>
        <CopyField label="Adresse" value={calendar} />
      </section>
      <section className="card">
        <h2>Meine Anmeldedaten</h2>
        <p className="muted">Bleiben nur auf diesem Gerät.</p>
        <ProfileForm key={version} />
      </section>
      <Backup onImport={() => { setVersion((v) => v + 1); onImport() }} />
      {file && (
        <section className="card">
          <h2>Daten</h2>
          <p className="muted">Stand: {Number.isNaN(Date.parse(file.generatedAt)) ? 'unbekannt' : formatWhen(file.generatedAt)}</p>
          {problems.map(([label, list]) => list.length > 0 && (
            <p key={label} className="warning">⚠ {label}: {list.map((s) => s.id).join(', ')}</p>
          ))}
        </section>
      )}
    </>
  )
}
