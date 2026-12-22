import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages liefert unter /laufevents-pwa/ aus
const base = '/laufevents-pwa/'

export default defineConfig({
  base,
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Laufevents',
        short_name: 'Laufevents',
        description: 'Anmeldefristen und Erinnerungen für Halbmarathons und Marathons',
        lang: 'de',
        theme_color: '#1C2333',
        background_color: '#1C2333',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Kalender und Daten nie mit der App-Seite beantworten
        navigateFallbackDenylist: [/\/data\//],
        runtimeCaching: [
          {
            // Immer erst frisch laden, offline gilt der letzte Stand
            urlPattern: /\/data\/events\.json$/,
            handler: 'NetworkFirst',
            options: { cacheName: 'events', networkTimeoutSeconds: 8 },
          },
        ],
      },
    }),
  ],
})
