// Logik des Service Workers, ohne DOM- oder Worker-Typen, damit sie prüfbar bleibt.
interface Client { url: string; focus(): Promise<unknown>; postMessage(message: unknown): void }
export interface Clients {
  matchAll(options: { type: 'window'; includeUncontrolled: boolean }): Promise<readonly Client[]>
  openWindow(url: string): Promise<unknown>
}

/** iOS verlangt zu jedem Push eine sichtbare Mitteilung, auch bei unlesbarem Inhalt. */
export function toNotification(data: string | undefined) {
  let note: Record<string, unknown> = {}
  try { note = { ...JSON.parse(data ?? '') } } catch { /* Ersatztext */ }
  const text = (key: string) => (typeof note[key] === 'string' && note[key] ? note[key] as string : undefined)
  return {
    title: text('title') ?? 'Laufevents',
    options: {
      body: text('body') ?? 'Es gibt Neuigkeiten zu deinen Läufen.',
      tag: text('tag'),
      data: { raceId: text('raceId') },
      icon: 'icons/icon-192.png',
    },
  }
}

export async function onNotificationClick(clients: Clients, scope: string, data: { raceId?: string } | undefined) {
  const hash = data?.raceId ? `#/lauf/${encodeURIComponent(data.raceId)}` : '#/einstellungen'
  const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true })
  const open = windows.find((w) => w.url.startsWith(scope))
  if (!open) {
    await clients.openWindow(scope + hash)
    return
  }
  const focused = await open.focus().then(() => true, () => false)
  // navigate() geht nur bei kontrollierten Fenstern; die App setzt den Anker selbst.
  open.postMessage({ type: 'navigate', hash })
  if (!focused) await clients.openWindow(scope + hash).catch(() => {})
}
