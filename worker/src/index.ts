import { cron } from './cron'
import { sendPush, type Fetch, type PushNote, type PushSubscription, type Vapid } from './push'
import { readRuntime, readUser, toStored, writeUser, type KV } from './store'

export interface Env extends Vapid {
  STATE: KV
  PAIRING_CODE: string
  ALLOWED_ORIGIN: string
  EVENTS_URL: string
}
export interface Deps {
  send: (subscription: PushSubscription, note: PushNote, ttl: number) => Promise<number>
  fetch: Fetch
  now: () => Date
}

const MAX_BODY = 20 * 1024

const digest = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))

/** Vergleicht die Hashwerte ohne vorzeitigen Abbruch. */
async function authorized(request: Request, code: string): Promise<boolean> {
  const header = request.headers.get('Authorization') ?? ''
  const [given, expected] = await Promise.all([digest(header), digest(`Bearer ${code}`)])
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= given[i] ^ expected[i]
  return Boolean(code) && diff === 0
}

/** Body bis zur Grenze, sonst null. */
async function readBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) return null
  const reader = request.body?.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const part = await reader?.read()
    if (!part || part.done) break
    size += part.value.byteLength
    if (size > MAX_BODY) {
      await reader?.cancel()
      return null
    }
    chunks.push(part.value)
  }
  return new Blob(chunks).text()
}

const empty = (status: number) => new Response(null, { status })

async function route(request: Request, env: Env, deps: Deps): Promise<Response> {
  const { pathname } = new URL(request.url)
  const action = `${request.method} ${pathname}`
  if (!['GET /state', 'PUT /state', 'DELETE /state', 'POST /test'].includes(action)) return empty(404)
  if (!await authorized(request, env.PAIRING_CODE)) return empty(401)

  if (action === 'GET /state') {
    const stored = await readUser(env.STATE)
    const gone = (await readRuntime(env.STATE)).runtime.goneEndpoint
    return Response.json({ paired: stored !== null && stored.subscription.endpoint !== gone })
  }
  if (action === 'DELETE /state') {
    await env.STATE.delete('user')
    await env.STATE.delete('runtime')
    return empty(204)
  }
  if (action === 'PUT /state') {
    const text = await readBody(request)
    if (text === null) return empty(413)
    let body: unknown
    try { body = JSON.parse(text) } catch { return empty(400) }
    const stored = toStored(body)
    if (!stored) return empty(400)
    await writeUser(env.STATE, stored)
    return empty(204)
  }
  const stored = await readUser(env.STATE)
  if (!stored) return empty(409)
  let status: number
  try {
    status = await deps.send(stored.subscription, {
      title: 'Laufevents: Test', body: 'Die Erinnerungen kommen auf diesem Gerät an.', tag: 'test',
    }, 600)
  } catch {
    return empty(502)
  }
  if (status === 404 || status === 410) {
    await env.STATE.delete('user')
    return empty(410)
  }
  return empty(status >= 200 && status < 300 ? 204 : 502)
}

export async function handleRequest(request: Request, env: Env, deps: Deps): Promise<Response> {
  const own = request.headers.get('Origin') === env.ALLOWED_ORIGIN
  // Auch Fehler brauchen CORS-Header, sonst meldet die App „nicht erreichbar“.
  const res = request.method === 'OPTIONS' ? empty(204) : await route(request, env, deps).catch(() => empty(500))
  res.headers.set('Vary', 'Origin')
  res.headers.set('Cache-Control', 'no-store')
  if (own) {
    res.headers.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN)
    res.headers.set('Access-Control-Allow-Methods', 'GET, PUT, POST, DELETE')
    res.headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    res.headers.set('Access-Control-Max-Age', '86400')
  }
  return res
}

export const runCron = (env: Env, deps: Deps) =>
  cron({ kv: env.STATE, eventsUrl: env.EVENTS_URL, fetch: deps.fetch, now: deps.now(), send: deps.send })

const live = (env: Env): Deps => {
  // Als Pfeilfunktion: ein abgelöstes fetch wirft im Worker 'Illegal invocation'.
  const request: Fetch = (url, init) => fetch(url, init)
  return {
    fetch: request,
    now: () => new Date(),
    send: (subscription, note, ttl) => sendPush(env, subscription, note, ttl, request),
  }
}

export default {
  fetch: (request: Request, env: Env) => handleRequest(request, env, live(env)),
  scheduled: (_controller: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) =>
    ctx.waitUntil(runCron(env, live(env))),
}
