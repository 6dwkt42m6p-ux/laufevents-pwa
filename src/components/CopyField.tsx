import { useState } from 'react'
import { PROFILE_FIELDS, loadProfile, saveProfile } from '../lib/storage'

export function CopyField({ label, value }: { label: string; value: string }) {
  const [result, setResult] = useState('')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setResult('Kopiert')
    } catch {
      setResult('Ging nicht, bitte markieren und kopieren')
    }
  }
  return (
    <div className="copy">
      <div className="copy-text">
        <span className="muted">{label}</span>
        <span className="copy-value">{value}</span>
      </div>
      <button type="button" onClick={copy} aria-label={`${label} kopieren`}>Kopieren</button>
      <span className="copy-result" role="status">{result}</span>
    </div>
  )
}

/** Kopierfelder der eigenen Anmeldedaten. */
export function ProfileCopyList() {
  const profile = loadProfile()
  const filled = PROFILE_FIELDS.filter(([key]) => profile[key])
  if (!filled.length) {
    return <p className="muted">Trag deine Anmeldedaten in den <a href="#/einstellungen">Einstellungen</a> ein, dann kannst du sie hier kopieren.</p>
  }
  return <>{filled.map(([key, label]) => <CopyField key={key} label={label} value={profile[key]} />)}</>
}

export function ProfileForm() {
  const [profile, setProfile] = useState(loadProfile)
  const [failed, setFailed] = useState(false)
  return (
    <>
      {PROFILE_FIELDS.map(([key, label]) => (
        <label key={key} className="field">
          {label}
          <input
            value={profile[key]}
            autoComplete="off"
            onChange={(e) => {
              const next = { ...profile, [key]: e.target.value }
              setProfile(next)
              setFailed(!saveProfile(next))
            }}
          />
        </label>
      ))}
      {failed && <p className="warning" role="alert">⚠ Speichern nicht möglich.</p>}
    </>
  )
}
