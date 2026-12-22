import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'
import { onNotificationClick, toNotification } from './lib/notify'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] }

// Wie zuvor bei registerType 'autoUpdate': neue Version sofort übernehmen.
self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
// Kalender und Daten nie mit der App-Seite beantworten
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/\/data\//] }))
// Immer erst frisch laden, offline gilt der letzte Stand
registerRoute(/\/data\/events\.json$/, new NetworkFirst({ cacheName: 'events', networkTimeoutSeconds: 8 }))

self.addEventListener('push', (event) => {
  const { title, options } = toNotification(event.data?.text())
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(onNotificationClick(self.clients, self.registration.scope, event.notification.data))
})
