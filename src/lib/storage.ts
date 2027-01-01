import type { EntryStatus, UserState } from '../../shared/types'

export interface Profile {
  name: string; birthDate: string; club: string; bestTime: string; emergencyContact: string; shirtSize: string
}
export const PROFILE_FIELDS: [keyof Profile, string][] = [
  ['name', 'Name'], ['birthDate', 'Geburtsdatum'], ['club', 'Verein'], ['bestTime', 'Bestzeit'],
  ['emergencyContact', 'Notfallkontakt'], ['shirtSize', 'Shirtgröße'],
]

const KEY = {
  user: 'laufevents.user', hidden: 'laufevents.hidden', profile: 'laufevents.profile', pairing: 'laufevents.pairing',
  push: 'laufevents.push', calendar: 'laufevents.calendar', checked: 'laufevents.checked',
}
const STATUS: EntryStatus[] = ['applied', 'accepted', 'rejected']

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const strings = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [])

function parse(text: string | null): unknown {
  try { return JSON.parse(text ?? 'null') } catch { return null }
}
const read = (key: string): unknown => {
  try { return parse(localStorage.getItem(key)) } catch { return null }
}
function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

const toUser = (x: unknown): UserState => {
  const o = isObject(x) ? x : {}
  const status = Object.entries(isObject(o.status) ? o.status : {})
    .filter((e): e is [string, EntryStatus] => STATUS.includes(e[1] as EntryStatus))
  return { favorites: strings(o.favorites), status: Object.fromEntries(status) }
}
const toProfile = (x: unknown): Profile => {
  const o = isObject(x) ? x : {}
  return Object.fromEntries(PROFILE_FIELDS.map(([k]) => [k, typeof o[k] === 'string' ? o[k] : ''])) as unknown as Profile
}

export const loadUser = () => toUser(read(KEY.user))
export const saveUser = (user: UserState) => write(KEY.user, user)
export const loadHidden = () => strings(read(KEY.hidden))
export const saveHidden = (hidden: string[]) => write(KEY.hidden, hidden)
export const loadProfile = () => toProfile(read(KEY.profile))
export const saveProfile = (profile: Profile) => write(KEY.profile, profile)
export const loadPairing = () => {
  const code = read(KEY.pairing)
  return typeof code === 'string' ? code : ''
}
export const savePairing = (code: string) => write(KEY.pairing, code)
/** 'removing': ausgeschaltet, aber der Dienst muss seine Daten noch löschen. */
export type PushState = 'off' | 'on' | 'removing'
export const loadPushState = (): PushState => {
  const state = read(KEY.push)
  return state === 'on' || state === 'removing' ? state : 'off'
}
export const savePushState = (state: PushState) => write(KEY.push, state)

/** Pfad des persönlichen Kalenders beim Dienst; leer = ausgeschaltet. */
export const loadCalendarPath = () => {
  const path = read(KEY.calendar)
  return typeof path === 'string' ? path : ''
}
export const saveCalendarPath = (path: string) => write(KEY.calendar, path)

const allChecked = () => {
  const all = read(KEY.checked)
  return isObject(all) ? all : {}
}
/** Abgehakte Punkte der Anmeldehilfe je Ausgabe. */
export const loadChecked = (id: string) => strings(allChecked()[id])
export const saveChecked = (id: string, items: string[]) => write(KEY.checked, { ...allChecked(), [id]: items })

/** Sicherung als JSON. Anmeldedaten nur auf ausdrücklichen Wunsch, der Kopplungscode nie. */
export function exportData(includeProfile: boolean): string {
  return JSON.stringify({
    version: 1, user: loadUser(), hidden: loadHidden(), ...(includeProfile && { profile: loadProfile() }),
  }, null, 2)
}

/** Nur mit Favoritenliste und Statusobjekt: sonst würde eine fremde Datei alles leeren. */
function readBackup(text: string) {
  const data = parse(text)
  if (!isObject(data) || data.version !== 1 || !isObject(data.user)) return null
  if (!Array.isArray(data.user.favorites) || !isObject(data.user.status)) return null
  return data
}
export const isBackup = (text: string) => readBackup(text) !== null

/** Ob auf dem Gerät etwas liegt, das ein Import überschreiben würde. */
export function hasOwnData(): boolean {
  const user = loadUser()
  return user.favorites.length > 0 || Object.keys(user.status).length > 0 || loadHidden().length > 0 ||
    Object.values(loadProfile()).some(Boolean)
}

/** Ersetzt Favoriten, Status und Ausgeblendete; Anmeldedaten nur, wenn die Sicherung welche enthält. */
export function importData(text: string): boolean {
  const data = readBackup(text)
  if (!data) return false
  let ok = saveUser(toUser(data.user))
  ok = saveHidden(strings(data.hidden)) && ok
  if (isObject(data.profile)) ok = saveProfile(toProfile(data.profile)) && ok
  return ok
}
