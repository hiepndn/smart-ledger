/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare let self: ServiceWorkerGlobalScope

// Precache before claiming clients — claiming too early on a first install can
// leave iOS with a blank shell while index.html is still downloading into cache.
const precacheManifest = self.__WB_MANIFEST
cleanupOutdatedCaches()
precacheAndRoute(precacheManifest)

// In vite dev, __WB_MANIFEST is empty; binding index.html there breaks reloads.
if (precacheManifest.length > 0) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('index.html'), {
      denylist: [/^\/api\//, /^\/auth\//, /^\/health/, /^\/internal\//, /^\/assets\//],
    }),
  )
}

self.addEventListener('message', (event) => {
  if (event.data && (event.data as { type?: string }).type === 'SKIP_WAITING') {
    void self.skipWaiting()
  }
})
clientsClaim()

type PushData = {
  title?: string
  body?: string
  link?: string
  type?: string
  silent?: boolean
  messageId?: string
  groupId?: string
  data?: {
    type?: string
    silent?: boolean
    link?: string
    messageId?: string
    groupId?: string
  }
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let title = 'ChiaLẹ'
      let body = 'Bạn có thông báo mới'
      let url = '/notifications'
      let messageId = ''
      let groupId = ''
      try {
        const data = event.data ? (event.data.json() as PushData) : null
        if (data?.silent || data?.type === 'probe' || data?.data?.silent || data?.data?.type === 'probe') {
          return
        }
        if (data?.title) title = data.title
        if (data?.body) body = data.body
        if (data?.link) url = data.link
        else if (data?.data?.link) url = data.data.link
        messageId = data?.messageId || data?.data?.messageId || ''
        groupId = data?.groupId || data?.data?.groupId || ''
      } catch {
        const text = event.data?.text()
        if (text) body = text
      }

      // iOS drops the push — and redelivers it later — if this handler returns
      // without showNotification. A background PWA often still looks "visible".
      const options: NotificationOptions & { renotify?: boolean } = {
        body,
        data: { url, messageId, groupId },
        icon: '/pwa-192.png',
        badge: '/pwa-192.png',
        tag: messageId ? `msg-${messageId}` : url,
        renotify: false,
      }
      await self.registration.showNotification(title, options)
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = (event.notification.data as { url?: string; groupId?: string; messageId?: string } | undefined) ?? {}
  const url = data.url || '/notifications'
  const target = new URL(url, self.location.origin).href
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clientList) {
        if (!('focus' in client)) continue
        client.postMessage({ type: 'chial.open', url, groupId: data.groupId ?? '', messageId: data.messageId ?? '' })
        await client.focus()
        return
      }
      await self.clients.openWindow(target)
    })(),
  )
})
