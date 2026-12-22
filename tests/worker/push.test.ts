// @vitest-environment node
import { createECDH, createPublicKey, verify } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { sendPush } from '../../worker/src/push'
import { decrypt, subscriber } from './helpers'

const b64 = (s: string) => Buffer.from(s, 'base64url')

function vapidKeys() {
  const ec = createECDH('prime256v1')
  ec.generateKeys()
  return { publicKey: ec.getPublicKey().toString('base64url'), privateKey: ec.getPrivateKey().toString('base64url') }
}

describe('Entschlüsselung', () => {
  it('liest den Testvektor aus RFC 8291, Anhang A', () => {
    const ua = createECDH('prime256v1')
    ua.setPrivateKey(b64('q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94'))
    const body = b64('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
    expect(decrypt(body, ua, b64('BTBZMqHH6r4Tts7J_aSIgg'))).toBe('When I grow up, I want to be a watermelon')
  })
})

describe('sendPush', () => {
  const keys = vapidKeys()
  const env = { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'https://example.org/app/' }
  const message = { title: 'Titel', body: 'Frist: 03.02.2027 (Uhrzeit unbekannt)', tag: 'k|1', raceId: 'offen' }

  it('verschlüsselt für das Abo und signiert mit VAPID', async () => {
    const { ua, auth, subscription } = subscriber()
    const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(null, { status: 201 }))
    expect(await sendPush(env, subscription, message, 120, fetch)).toBe(201)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe(subscription.endpoint)
    expect(init.method?.toUpperCase()).toBe('POST')
    expect(init.redirect).toBe('manual')
    const headers = new Headers(init.headers)
    expect(headers.get('content-encoding')).toBe('aes128gcm')
    expect(headers.get('ttl')).toBe('120')
    expect(JSON.parse(decrypt(init.body as Uint8Array, ua, auth))).toEqual(message)

    const [, jwt, k] = headers.get('authorization')!.match(/^vapid t=([^,]+), k=(.+)$/)!
    expect(k).toBe(keys.publicKey)
    const [head, claims, signature] = jwt.split('.')
    const point = b64(keys.publicKey)
    const publicKey = createPublicKey({ format: 'jwk', key: {
      kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url'),
    } })
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, b64(signature))).toBe(true)
    const payload = JSON.parse(b64(claims).toString())
    expect(payload.aud).toBe('https://web.push.apple.com')
    expect(payload.sub).toBe(env.VAPID_SUBJECT)
    expect(payload.exp - Date.now() / 1000).toBeLessThanOrEqual(24 * 3600)
  })
})
