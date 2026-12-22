// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { createECDH } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

const dir = mkdtempSync(join(tmpdir(), 'keys-'))
const file = join(dir, '.dev.vars')
const run = () => execFileSync(process.execPath, ['worker/scripts/gen-keys.mjs', file], { encoding: 'utf8', stdio: 'pipe' })
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('gen-keys', () => {
  it('schreibt Schlüsselpaar und Code mit Rechten 600, ohne Geheimnisse auszugeben', () => {
    const output = run()
    const vars = Object.fromEntries(readFileSync(file, 'utf8').trim().split('\n').map((l) => l.split('=')))
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(Buffer.from(vars.PAIRING_CODE, 'base64url')).toHaveLength(16)
    const ec = createECDH('prime256v1')
    ec.setPrivateKey(Buffer.from(vars.VAPID_PRIVATE_KEY, 'base64url'))
    expect(ec.getPublicKey().toString('base64url')).toBe(vars.VAPID_PUBLIC_KEY)
    expect(Buffer.from(vars.VAPID_PRIVATE_KEY, 'base64url')).toHaveLength(32)
    expect(output).not.toContain(vars.PAIRING_CODE)
    expect(output).not.toContain(vars.VAPID_PRIVATE_KEY)
    expect(output).toContain(vars.VAPID_PUBLIC_KEY)
  })
  it('überschreibt vorhandene Schlüssel nicht', () => {
    const before = readFileSync(file, 'utf8')
    expect(run).toThrow()
    expect(readFileSync(file, 'utf8')).toBe(before)
  })
})
