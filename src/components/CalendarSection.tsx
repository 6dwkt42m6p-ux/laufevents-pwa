import { useState } from 'react'
import { calendarUrl, disableCalendar, enableCalendar } from '../lib/calendar'
import { pushConfig } from '../lib/push'
import { CopyField } from './CopyField'

const webcal = (url: string) => url.replace(/^https?:/, 'webcal:')

/** Abo der markierten Läufe; ohne Erinnerungsdienst das öffentliche Abo mit allen Terminen. */
export default function CalendarSection({ onSynced }: { onSynced: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  if (!pushConfig()) {
    const all = new URL(`${import.meta.env.BASE_URL}data/laufevents.ics`, location.origin).href
    return (
      <section className="card">
        <h2>Kalender-Abo</h2>
        <p className="muted">Alle Termine in deinem Kalender. Das iPhone zeigt bei Abos nicht immer Erinnerungen an.</p>
        <a className="button primary" href={webcal(all)}>Im Kalender abonnieren</a>
        <CopyField label="Adresse" value={all} />
      </section>
    )
  }

  const url = calendarUrl()
  const run = async (action: () => Promise<string>, done: string) => {
    setBusy(true)
    setMessage('')
    const error = await action()
    setBusy(false)
    setMessage(error || done)
    if (!error) onSynced()
  }
  return (
    <section className="card">
      <h2>Apple Kalender</h2>
      <p className="muted">Anmeldestart, Fristen und Lauftag deiner markierten Läufe, mit Hinweisen vor jedem Anmeldestart.</p>
      {url ? (
        <>
          <a className="button primary" href={webcal(url)}>Im Kalender abonnieren</a>
          <p className="muted">Lass beim Abonnieren „Hinweise entfernen“ ausgeschaltet, sonst erinnert dich der Kalender nicht.
            Neue Sterne erscheinen, sobald das iPhone das Abo aktualisiert.</p>
          <CopyField label="Geheime Adresse, nicht weitergeben" value={url} />
          <div className="row">
            <button type="button" disabled={busy} onClick={() => run(disableCalendar, 'Ausgeschaltet. Lösche das Abo auch im Kalender.')}>
              Kalender ausschalten
            </button>
          </div>
        </>
      ) : (
        <button type="button" className="primary" disabled={busy} onClick={() => run(enableCalendar, 'Eingeschaltet. Jetzt abonnieren.')}>
          Kalender einschalten
        </button>
      )}
      <p role="status">{message}</p>
    </section>
  )
}
