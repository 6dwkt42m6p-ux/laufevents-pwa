import { buildPushPayload, type PushSubscription } from '@block65/webcrypto-web-push'

export type { PushSubscription }
export type PushNote = { title: string; body: string; tag: string; raceId?: string }
export interface Vapid { VAPID_PUBLIC_KEY: string; VAPID_PRIVATE_KEY: string; VAPID_SUBJECT: string }
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

/** Verschlüsselt nach RFC 8291, signiert nach RFC 8292 und liefert den Status des Push-Dienstes. */
export async function sendPush(
  env: Vapid, subscription: PushSubscription, note: PushNote, ttl: number, fetch: Fetch,
): Promise<number> {
  const init = await buildPushPayload(
    { data: note, options: { ttl: Math.max(60, Math.floor(ttl)), urgency: 'high' } },
    subscription,
    { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY },
  )
  // Keine Weiterleitungen: die Adresse stammt von außen.
  const res = await fetch(subscription.endpoint, { ...(init as RequestInit), redirect: 'manual' })
  return res.status
}
