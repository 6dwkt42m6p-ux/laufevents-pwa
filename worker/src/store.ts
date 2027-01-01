import type { EntryStatus, UserState } from '../../shared/types'
import type { PushSubscription } from './push'

/** Teil von KVNamespace, den der Worker braucht. */
export interface KV {
  get(key: string): Promise<string | null>
  put(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
}
export interface Stored { subscription: PushSubscription; user: UserState }
export interface Runtime {
  /** Reminder-Schlüssel → Versandzeit */
  sent: Record<string, string>
  /** Zuletzt gesehener Datenstand und Termine je Favorit ('editionId|field' → Wert) */
  seen: { generatedAt?: string; races: Record<string, Record<string, string>> }
  lastStaleWarning?: string
  /** Adresse, für die der Push-Dienst 404/410 gemeldet hat; sie gilt als nicht gekoppelt. */
  goneEndpoint?: string
}

const PUSH_HOSTS = ['web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com']
const STATUS: EntryStatus[] = ['applied', 'accepted', 'rejected']

type Obj = Record<string, unknown>
const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const isName = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 100

function isKey(x: unknown, bytes: number): x is string {
  if (typeof x !== 'string' || x.length > 200 || !/^[A-Za-z0-9_-]+={0,2}$/.test(x)) return false
  try { return atob(x.replace(/-/g, '+').replace(/_/g, '/')).length === bytes } catch { return false }
}

function isPushEndpoint(x: unknown): x is string {
  if (typeof x !== 'string' || x.length > 2000) return false
  try {
    const url = new URL(x)
    return url.protocol === 'https:' && PUSH_HOSTS.includes(url.hostname) && !url.port && !url.username && !url.password
  } catch { return false }
}

/** Favoriten und Status aus fremdem JSON, sonst null. */
export function toUser(x: unknown): UserState | null {
  if (!isObject(x)) return null
  const { favorites, status } = x
  if (!Array.isArray(favorites) || favorites.length > 200 || !favorites.every(isName)) return null
  if (!isObject(status)) return null
  const entries = Object.entries(status)
  if (entries.length > 500 || !entries.every(([k, v]) => isName(k) && STATUS.includes(v as EntryStatus))) return null
  return { favorites, status: Object.fromEntries(entries) as UserState['status'] }
}

/** Prüft den Body von PUT /state und übernimmt nur die bekannten Felder. */
export function toStored(x: unknown): Stored | null {
  if (!isObject(x) || !isObject(x.subscription) || !isObject(x.user)) return null
  const { endpoint, expirationTime = null, keys } = x.subscription
  if (!isPushEndpoint(endpoint) || !isObject(keys) || !isKey(keys.p256dh, 65) || !isKey(keys.auth, 16)) return null
  if (expirationTime !== null && typeof expirationTime !== 'number') return null
  const user = toUser(x.user)
  if (!user) return null
  return {
    subscription: { endpoint, expirationTime, keys: { p256dh: keys.p256dh, auth: keys.auth } },
    user,
  }
}

function parse(text: string | null): unknown {
  try { return JSON.parse(text ?? 'null') } catch { return null }
}

export const readUser = async (kv: KV) => toStored(parse(await kv.get('user')))

/** Schreibt nur bei Änderung. */
async function write(kv: KV, key: string, value: unknown) {
  const next = JSON.stringify(value)
  if (await kv.get(key) !== next) await kv.put(key, next)
}
export const writeUser = (kv: KV, stored: Stored) => write(kv, 'user', stored)

/** Stand für den persönlichen Kalender, unabhängig von Push. */
export const readCalendar = async (kv: KV) => toUser(parse(await kv.get('calendar')))
export const writeCalendar = (kv: KV, user: UserState) => write(kv, 'calendar', user)

export const emptyRuntime = (): Runtime => ({ sent: {}, seen: { races: {} } })

export async function readRuntime(kv: KV): Promise<{ raw: string | null; runtime: Runtime }> {
  const raw = await kv.get('runtime')
  const x = parse(raw)
  const runtime = emptyRuntime()
  if (isObject(x)) {
    if (isObject(x.sent)) runtime.sent = x.sent as Runtime['sent']
    if (isObject(x.seen)) {
      if (typeof x.seen.generatedAt === 'string') runtime.seen.generatedAt = x.seen.generatedAt
      if (isObject(x.seen.races)) runtime.seen.races = x.seen.races as Runtime['seen']['races']
    }
    if (typeof x.lastStaleWarning === 'string') runtime.lastStaleWarning = x.lastStaleWarning
    if (typeof x.goneEndpoint === 'string') runtime.goneEndpoint = x.goneEndpoint
  }
  return { raw, runtime }
}
