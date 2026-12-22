// Erzeugt VAPID-Schlüsselpaar und Kopplungscode in worker/.dev.vars (gitignored, Rechte 600).
// Gibt nur den öffentlichen Schlüssel aus.
import { createECDH, randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const target = process.argv[2] ?? fileURLToPath(new URL('../.dev.vars', import.meta.url))
const ec = createECDH('prime256v1')
ec.generateKeys()
// getPrivateKey lässt führende Nullbytes weg, JWK braucht 32 Byte.
const privateKey = Buffer.alloc(32)
const raw = ec.getPrivateKey()
raw.copy(privateKey, 32 - raw.length)
const publicKey = ec.getPublicKey().toString('base64url')

try {
  writeFileSync(target, [
    `PAIRING_CODE=${randomBytes(16).toString('base64url')}`,
    `VAPID_PRIVATE_KEY=${privateKey.toString('base64url')}`,
    `VAPID_PUBLIC_KEY=${publicKey}`,
    '',
  ].join('\n'), { flag: 'wx', mode: 0o600 })
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  console.error(`${target} gibt es schon. Neue Schlüssel entwerten die Kopplung: Datei dafür selbst löschen.`)
  process.exit(1)
}
console.log(`Geschrieben: ${target}\nÖffentlicher VAPID-Schlüssel: ${publicKey}`)
