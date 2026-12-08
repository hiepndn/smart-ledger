/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare let self: ServiceWorkerGlobalScope

void self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), {
    denylist: [/^\/api\//, /^\/auth\//, /^\/health/, /^\/internal\//],
  }),
)

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let title = 'ChiaLẹ'
      let body = 'Bạn có thông báo mới'
      let url = '/notifications'
      try {
        const data = event.data
          ? (event.data.json() as {
              title?: string
              body?: string
              link?: string
              type?: string
              silent?: boolean
              data?: { type?: string; silent?: boolean; link?: string }
            })
          : null
        if (data?.silent || data?.type === 'probe' || data?.data?.silent || data?.data?.type === 'probe') {
          return
        }
        if (data?.title) title = data.title
        if (data?.body) body = data.body
        if (data?.link) url = data.link
        else if (data?.data?.link) url = data.data.link
      } catch {
        const text = event.data?.text()
        if (text) body = text
      }

      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (windows.some((c) => (c as WindowClient).visibilityState === 'visible')) {
        return
      }

      await self.registration.showNotification(title, {
        body,
        data: { url },
        icon: '/pwa-192.png',
        badge: '/pwa-192.png',
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data as { url?: string } | undefined)?.url ?? '/notifications'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          void client.navigate(url)
          return client.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
