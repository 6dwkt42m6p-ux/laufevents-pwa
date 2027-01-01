/** Persönlicher Kalender beim Erinnerungsdienst, unabhängig von Push. Alle Funktionen liefern '' bei Erfolg. */
import { isDateOnly, endOf } from '../../shared/time'
import type { Edition, Race } from '../../shared/types'
import type { EventField } from '../../shared/calendar'
import { BAD_CODE, NO_CODE, RETRY, call, failure, isPairingCode, pushConfig, queue } from './push'
import { loadCalendarPath, loadPairing, loadUser, saveCalendarPath } from './storage'

// Eigene Warteschlange: beim Verlassen der App soll die Anfrage nicht erst auf Push warten.
const serial = queue('Der Kalender ließ sich nicht abgleichen.')

/** Geheime Adresse des Abos, leer wenn ausgeschaltet. */
export function calendarUrl(): string {
  const config = pushConfig()
  const path = loadCalendarPath()
  return config && path ? `${config.url}${path}` : ''
}

async function put(): Promise<string> {
  const res = await call('PUT', '/calendar', loadUser())
  if (!res.ok) return failure(res.status)
  const { path } = await res.json() as { path?: unknown }
  if (typeof path !== 'string' || !path.startsWith('/kalender/')) return 'Der Erinnerungsdienst liefert keine Kalenderadresse.'
  return saveCalendarPath(path) ? '' : 'Speichern auf diesem Gerät nicht möglich.'
}

export function enableCalendar(): Promise<string> {
  if (!loadPairing()) return Promise.resolve(`${NO_CODE} Speichere ihn zuerst.`)
  if (!isPairingCode(loadPairing())) return Promise.resolve(BAD_CODE)
  return serial(put, RETRY)
}

export const disableCalendar = (): Promise<string> => serial(async () => {
  const res = await call('DELETE', '/calendar')
  if (!res.ok) return failure(res.status)
  saveCalendarPath('')
  return ''
}, RETRY)

/** Gibt geänderte Favoriten und Status weiter; bei jedem Öffnen und nach Änderungen. */
export function syncCalendar(): Promise<string> {
  if (!calendarUrl()) return Promise.resolve('')
  return serial(async () => (calendarUrl() ? put() : ''))
}

/** Adresse eines einzelnen Termins; leer bei Schätzungen, Vergangenem und ohne Dienst. */
export function singleEventUrl(edition: Edition, race: Race, field: EventField, now: Date): string {
  const config = pushConfig()
  const fact = edition[field]
  if (!config || !fact || fact.level === 'estimated') return ''
  const over = isDateOnly(fact.value) ? endOf(fact.value, race.tz) : new Date(fact.value)
  return over > now ? `${config.url}/termin/${encodeURIComponent(edition.id)}/${field}.ics` : ''
}
