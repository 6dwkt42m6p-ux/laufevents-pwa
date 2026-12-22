import { createDecipheriv, createECDH, hkdfSync, randomBytes, type ECDH } from 'node:crypto'

/** Empfängerseite von RFC 8291 mit node:crypto, unabhängig von der Versandbibliothek. */
export function decrypt(body: Uint8Array, ua: ECDH, auth: Uint8Array): string {
  const data = Buffer.from(body)
  const salt = data.subarray(0, 16)
  const sender = data.subarray(21, 21 + data[20])
  const record = data.subarray(21 + data[20])
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), sender])
  const ikm = Buffer.from(hkdfSync('sha256', ua.computeSecret(sender), auth, info, 32))
  const key = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16))
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12))
  const cipher = createDecipheriv('aes-128-gcm', key, nonce)
  cipher.setAuthTag(record.subarray(-16))
  const plain = Buffer.concat([cipher.update(record.subarray(0, -16)), cipher.final()])
  return plain.subarray(0, plain.lastIndexOf(2)).toString('utf8')
}

/** Erfundenes Abo samt Empfängerschlüssel. */
export function subscriber(endpoint = 'https://web.push.apple.com/test-abo') {
  const ua = createECDH('prime256v1')
  ua.generateKeys()
  const auth = randomBytes(16)
  return {
    ua, auth,
    subscription: {
      endpoint, expirationTime: null,
      keys: { p256dh: ua.getPublicKey().toString('base64url'), auth: auth.toString('base64url') },
    },
  }
}

export class MemoryKV {
  data = new Map<string, string>()
  writes: string[] = []
  async get(key: string) { return this.data.get(key) ?? null }
  async put(key: string, value: string) { this.writes.push(`put ${key}`); this.data.set(key, value) }
  async delete(key: string) { this.writes.push(`delete ${key}`); this.data.delete(key) }
  json(key: string) { const v = this.data.get(key); return v === undefined ? undefined : JSON.parse(v) }
}
