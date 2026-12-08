import { fetchVapidPublicKey, subscribePush, unsubscribePush } from '../api/notifications'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

function isStandalonePwa() {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || Boolean(nav.standalone)
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export type PushStatus = 'on' | 'prompt' | 'denied' | 'need-pwa' | 'unsupported'

/** Subscribe if permission already granted; otherwise say whether we should ask. */
export async function syncWebPush(): Promise<PushStatus> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported'
  }
  if (isIos() && !isStandalonePwa()) return 'need-pwa'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission === 'granted') {
    try {
      await enableWebPush()
      return 'on'
    } catch {
      return 'prompt'
    }
  }
  return 'prompt'
}

async function showLocalBanner(body: string) {
  try {
    const reg = await navigator.serviceWorker.ready
    await reg.showNotification('ChiaLẹ', {
      body,
      icon: '/pwa-192.png',
      badge: '/pwa-192.png',
      tag: 'chial-push-test',
      renotify: true,
      data: { url: '/notifications' },
    })
  } catch {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('ChiaLẹ', { body, icon: '/pwa-192.png' })
    }
  }
}

export async function enableWebPush(): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Trình duyệt không hỗ trợ thông báo đẩy')
  }
  if (isIos() && !isStandalonePwa()) {
    throw new Error('Thêm ChiaLẹ ra Màn hình chính rồi bật thông báo trong app')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Bạn đã từ chối quyền thông báo')
  }
  const { publicKey } = await fetchVapidPublicKey()
  if (!publicKey) {
    throw new Error('Chưa cấu hình VAPID trên máy chủ')
  }
  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing) await existing.unsubscribe().catch(() => {})
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  })
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('Không lấy được khóa đăng ký push')
  }
  await subscribePush({
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
  })
  await showLocalBanner('Thông báo hệ thống đã bật. Khi có tin mới sẽ hiện như thế này.')
  return 'Đã bật thông báo đẩy trên thiết bị này'
}

export async function disableWebPush(): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'Trình duyệt không hỗ trợ push'
  }
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (!sub) return 'Chưa bật thông báo đẩy'
  await unsubscribePush(sub.endpoint)
  await sub.unsubscribe()
  return 'Đã tắt thông báo đẩy'
}
