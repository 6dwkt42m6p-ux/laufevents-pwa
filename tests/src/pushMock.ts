import { vi } from 'vitest'

/** Erfundene Push-Umgebung: installierte App, Berechtigung wird erteilt, ein Abo lässt sich anlegen. */
export function stubPush({ standalone = true, permission = 'granted' as NotificationPermission } = {}) {
  vi.stubEnv('VITE_PUSH_URL', 'https://push.example.org/')
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BAECAw')
  const calls: string[] = []
  const state = { subscription: null as null | ReturnType<typeof makeSub>, permission, paired: false, status: 204, offline: false }
  let n = 0
  function makeSub() {
    const endpoint = `https://web.push.apple.com/abo-${++n}`
    return {
      endpoint,
      toJSON: () => ({ endpoint, keys: { p256dh: 'p', auth: 'a' } }),
      unsubscribe: async () => { calls.push('unsubscribe'); state.subscription = null; return true },
    }
  }
  const pushManager = {
    getSubscription: async () => state.subscription,
    subscribe: vi.fn<(options: PushSubscriptionOptionsInit) => Promise<ReturnType<typeof makeSub>>>(
      async () => { calls.push('subscribe'); return (state.subscription = makeSub()) }),
  }
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', {
    get permission() { return state.permission },
    requestPermission: vi.fn(async () => { calls.push('permission'); return state.permission }),
  })
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: standalone && query.includes('standalone') }))
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: Object.assign(new EventTarget(), { ready: Promise.resolve({ pushManager }), startMessages: () => {} }),
  })
  const server = vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.startsWith('https://push.example.org/')) return new Response('', { status: 404 })
    if (state.offline) throw new TypeError('offline')
    const method = init?.method ?? 'GET'
    calls.push(`${method} ${new URL(url).pathname}`)
    if (state.status === 401) return new Response(null, { status: 401 })
    if (url.endsWith('/calendar')) {
      if (state.status >= 400) return new Response(null, { status: state.status })
      return method === 'PUT' ? Response.json({ path: '/kalender/abc.ics' }) : new Response(null, { status: 204 })
    }
    if (method === 'GET') return Response.json({ paired: state.paired })
    if (method === 'PUT') state.paired = true
    if (method === 'DELETE') state.paired = false
    return new Response(null, { status: state.status })
  })
  vi.stubGlobal('fetch', server)
  return { calls, state, server, pushManager }
}

export function removePush() {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.unstubAllEnvs()
}
