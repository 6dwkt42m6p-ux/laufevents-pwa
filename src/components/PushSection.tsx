import { useState, type FormEvent } from 'react'
import { BAD_CODE, deviceSupport, disablePush, enablePush, EXPIRED, isPairingCode, pushConfig, testPush } from '../lib/push'
import { loadPairing, loadPushState, savePairing } from '../lib/storage'

/** Kopplungscode, Push an/aus und Test-Push. */
export default function PushSection({ syncError, onSynced }: { syncError: string; onSynced: () => void }) {
  const [code, setCode] = useState('')
  const [codeMessage, setCodeMessage] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  // Sagt der Dienst „erloschen“, muss der Knopf zum Erneuern sofort da sein.
  const [expired, setExpired] = useState(false)

  if (!pushConfig()) {
    return (
      <section className="card">
        <h2>Mitteilungen</h2>
        <p className="muted">Push-Erinnerungen sind noch nicht verfügbar, weil der Erinnerungsdienst in dieser Version
          nicht eingerichtet ist. Bis dahin hilft dir das Kalender-Abo.</p>
      </section>
    )
  }

  const support = deviceSupport()
  const state = loadPushState()
  const paired = loadPairing() !== ''

  const save = (e: FormEvent) => {
    e.preventDefault()
    const value = code.replace(/\s/g, '')
    if (!value) return
    if (!isPairingCode(value)) {
      setCodeMessage(BAD_CODE)
      return
    }
    const ok = savePairing(value)
    setCode('')
    setCodeMessage(ok ? 'Code gespeichert' : 'Speichern auf diesem Gerät nicht möglich.')
  }
  // action() läuft sofort im Tipp, sonst verweigert iOS die Berechtigungsfrage.
  const run = (action: () => Promise<string>, done: string, synced = true) => {
    const pending = action()
    setBusy(true)
    setMessage('')
    pending.then((error) => {
      setBusy(false)
      setMessage(error || done)
      if (error === EXPIRED) setExpired(true)
      else if (!error) setExpired(false)
      if (!error && synced) onSynced()
    }, () => {
      setBusy(false)
      setMessage('Das hat nicht geklappt.')
    })
  }

  return (
    <>
      <section className="card">
        <h2>Kopplung</h2>
        <p className="muted">{paired ? 'Ein Kopplungscode ist gespeichert.' : 'Füge den Kopplungscode ein.'}</p>
        <form onSubmit={save}>
          <label className="field">
            Kopplungscode
            <input type="password" autoComplete="off" autoCapitalize="none" spellCheck={false}
              value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <div className="row"><button type="submit">Code speichern</button></div>
        </form>
        <p role="status">{codeMessage}</p>
      </section>
      <section className="card">
        <h2>Mitteilungen</h2>
        {support === 'install' && (
          <p className="muted">Push gibt es nur in der installierten App: in Safari auf „Teilen“ und „Zum Home-Bildschirm“
            tippen, die App dort öffnen und hier den Code einfügen.</p>
        )}
        {support === 'unsupported' && <p className="muted">Dieses Gerät unterstützt keine Push-Mitteilungen.</p>}
        {support === 'ok' && (
          <>
            <p className="muted">
              {state === 'on' ? 'Push ist eingeschaltet.' : 'Erinnerungen für deine Favoriten als Mitteilung.'}
              {state === 'removing' && ' Die Daten beim Dienst werden beim nächsten Öffnen gelöscht.'}
            </p>
            <div className="row">
              {(state !== 'on' || syncError !== '' || expired) && (
                <button type="button" disabled={busy} onClick={() => run(enablePush, 'Eingeschaltet')}>
                  {state === 'on' ? 'Push erneut einschalten' : 'Push einschalten'}
                </button>
              )}
              {state === 'on' && (
                <>
                  <button type="button" disabled={busy} onClick={() => run(testPush, 'Test verschickt', false)}>Test-Push senden</button>
                  <button type="button" disabled={busy} onClick={() => run(disablePush, 'Ausgeschaltet')}>Push ausschalten</button>
                </>
              )}
            </div>
          </>
        )}
        <p role="status">{message}</p>
      </section>
    </>
  )
}
