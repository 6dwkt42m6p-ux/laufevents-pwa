import { loadPairing, loadPushState, loadUser, savePushState } from './storage'

const UNREACHABLE = 'Der Erinnerungsdienst ist nicht erreichbar.'
const OFFLINE = `${UNREACHABLE} Beim nächsten Öffnen wird es erneut versucht.`
export const RETRY = `${UNREACHABLE} Bitte noch einmal tippen.`
export const BAD_CODE = 'Der Kopplungscode enthält ungültige Zeichen. Füge ihn neu ein.'
const DENIED = 'Mitteilungen sind nicht erlaubt. Erlaube sie in den iPhone-Einstellungen unter Mitteilungen.'
export const EXPIRED = 'Die Kopplung ist erloschen. Bitte Push erneut einschalten.'
export const NO_CODE = 'Es fehlt der Kopplungscode.'

export function pushConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_PUSH_URL as string | undefined
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null
}

/** iOS liefert Push nur an die vom Home-Bildschirm gestartete App. */
export function deviceSupport(): 'ok' | 'install' | 'unsupported' {
  const installed = window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  if (!installed && typeof window.matchMedia === 'function') return 'install'
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'ok' : 'unsupported'
}

class NetworkError extends Error {}

export const isPairingCode = (code: string) => /^[A-Za-z0-9_-]+$/.test(code)

/**
 * Warteschlange: nacheinander, damit nie ein verspätetes PUT hinter einem DELETE ankommt.
 * offline: Text bei Netzfehlern; local: Text, wenn es am Gerät scheitert.
 */
export function queue(defaultLocal: string) {
  let chain: Promise<unknown> = Promise.resolve()
  return (task: () => Promise<string>, offline = OFFLINE, local = defaultLocal): Promise<string> => {
    const result = chain.then(task).catch((error) => (error instanceof NetworkError ? offline : local))
    chain = result
    return result
  }
}
const serial = queue('Die Erinnerungen ließen sich auf diesem Gerät nicht abgleichen.')

export async function call(method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { Authorization: `Bearer ${loadPairing()}` }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const url = `${pushConfig()!.url}${path}`
  // keepalive: die Anfrage soll das Schließen der App überstehen.
  const init: RequestInit = {
    method, headers: new Headers(headers), body: body === undefined ? undefined : JSON.stringify(body),
    keepalive: true, signal: AbortSignal.timeout(15_000),
  }
  try {
    return await fetch(url, init)
  } catch {
    throw new NetworkError()
  }
}

export function failure(status: number) {
  if (status === 401) return 'Der Kopplungscode wird nicht angenommen. Füge ihn in den Einstellungen neu ein.'
  if (status === 409 || status === 410) return EXPIRED
  if (status === 502) return 'Die Mitteilung wurde nicht zugestellt. Versuche es später noch einmal.'
  return `Der Erinnerungsdienst meldet den Fehler ${status}.`
}
const result = (res: Response) => (res.ok ? '' : failure(res.status))

async function pushManager() {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Kein Service Worker')), 10_000) })
  try {
    return (await Promise.race([navigator.serviceWorker.ready, timeout])).pushManager
  } finally {
    clearTimeout(timer)
  }
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

const put = async (subscription: PushSubscription) =>
  result(await call('PUT', '/state', { subscription: subscription.toJSON(), user: loadUser() }))

/**
 * Nur direkt aus einem Tipp aufrufen: die Berechtigungsfrage muss vor jedem await stehen.
 * Alle Funktionen liefern '' bei Erfolg, sonst einen Satz für die Oberfläche.
 */
export async function enablePush(): Promise<string> {
  const config = pushConfig()
  if (!config) return 'Push ist in dieser Version nicht eingerichtet.'
  if (!loadPairing()) return `${NO_CODE} Speichere ihn zuerst.`
  if (!isPairingCode(loadPairing())) return BAD_CODE
  if (await Notification.requestPermission() !== 'granted') return DENIED
  return serial(async () => {
    const manager = await pushManager()
    // Immer frisch: ein altes Abo kann beim Push-Dienst schon erloschen sein.
    await (await manager.getSubscription())?.unsubscribe()
    const subscription = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(config.key) })
    const error = await put(subscription)
    if (!error) savePushState('on')
    return error
  }, RETRY, 'Push ließ sich auf diesem Gerät nicht einschalten. Bitte noch einmal tippen.')
}

async function remove() {
  const error = result(await call('DELETE', '/state'))
  if (!error) savePushState('off')
  return error
}

export function disablePush(): Promise<string> {
  savePushState('removing')
  return serial(async () => {
    try {
      await (await (await pushManager()).getSubscription())?.unsubscribe()
    } catch { /* Das Löschen beim Dienst zählt. */ }
    return remove()
  })
}

/** Gleicht den Stand mit dem Dienst ab; bei jedem Öffnen und nach Änderungen. */
export function syncPush(): Promise<string> {
  if (!pushConfig() || loadPushState() === 'off') return Promise.resolve('')
  return serial(async () => {
    const state = loadPushState()
    if (state === 'off') return ''
    if (!loadPairing()) return NO_CODE
    if (state === 'removing') return remove()
    if (Notification.permission !== 'granted') return DENIED
    const subscription = await (await pushManager()).getSubscription()
    if (!subscription) return EXPIRED
    const res = await call('GET', '/state')
    if (!res.ok) return failure(res.status)
    // Der Dienst hat die Adresse gelöscht (404/410): nicht stillschweigend wieder anlegen.
    if (!(await res.json() as { paired?: boolean }).paired) return EXPIRED
    return put(subscription)
  })
}

export const testPush = () => serial(async () => result(await call('POST', '/test')), RETRY)
