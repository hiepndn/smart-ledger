import { fetchVapidPublicKey, subscribePush, unsubscribePush } from '../api/notifications'

const ENABLED_KEY = 'chial.push.enabled'
const DISMISS_KEY = 'chial.push.prompt.dismissed'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

function sameApplicationServerKey(current: ArrayBuffer | null, expected: Uint8Array) {
  if (!current) return false
  const actual = new Uint8Array(current)
  if (actual.length !== expected.length) return false
  return actual.every((value, index) => value === expected[index])
}

export function isStandalonePwa() {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || Boolean(nav.standalone)
}

export function isIosDevice() {
  if (typeof window === 'undefined') return false
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function isIos() {
  return isIosDevice()
}

/** iPhone/iPad mở bằng Safari (chưa Add to Home Screen) thì Web Push không chạy. */
export function needsIosHomeScreen() {
  return isIosDevice() && !isStandalonePwa()
}

function readFlag(key: string) {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeFlag(key: string, on: boolean) {
  try {
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch {
    // private mode
  }
}

export function isPushEnabledOnThisDevice() {
  return readFlag(ENABLED_KEY)
}

export function isPushPromptDismissed() {
  return readFlag(DISMISS_KEY)
}

export function dismissPushPrompt() {
  writeFlag(DISMISS_KEY, true)
}

export type PushStatus = 'on' | 'prompt' | 'denied' | 'need-pwa' | 'unsupported'

async function registerSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Trình duyệt không hỗ trợ thông báo đẩy')
  }
  if (isIos() && !isStandalonePwa()) {
    throw new Error('Thêm ChiaLẹ ra Màn hình chính rồi bật thông báo trong app')
  }
  const { publicKey } = await fetchVapidPublicKey()
  if (!publicKey) {
    throw new Error('Chưa cấu hình VAPID trên máy chủ')
  }
  const reg = await navigator.serviceWorker.ready
  const applicationServerKey = urlBase64ToUint8Array(publicKey)
  let sub = await reg.pushManager.getSubscription()
  if (sub && !sameApplicationServerKey(sub.options.applicationServerKey, applicationServerKey)) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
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
  writeFlag(ENABLED_KEY, true)
  writeFlag(DISMISS_KEY, true)
}

/** Quiet: keep existing subscription, never show the test banner. */
export async function syncWebPush(): Promise<PushStatus> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'unsupported'
  }
  if (isIos() && !isStandalonePwa()) {
    return isPushEnabledOnThisDevice() ? 'on' : 'need-pwa'
  }
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission === 'granted') {
    try {
      await registerSubscription()
      return 'on'
    } catch {
      writeFlag(ENABLED_KEY, false)
      writeFlag(DISMISS_KEY, false)
      return 'prompt'
    }
  }
  if (isPushEnabledOnThisDevice() || isPushPromptDismissed()) return 'on'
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
      data: { url: '/notifications' },
    })
  } catch {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('ChiaLẹ', { body, icon: '/pwa-192.png' })
    }
  }
}

/** User tapped “Bật” — subscribe once and show a single confirmation banner. */
export async function enableWebPush(): Promise<string> {
  if (isIos() && !isStandalonePwa()) {
    throw new Error('Thêm ChiaLẹ ra Màn hình chính rồi bật thông báo trong app')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Bạn đã từ chối quyền thông báo')
  }
  await registerSubscription()
  await showLocalBanner('Thông báo hệ thống đã bật. Khi có tin mới sẽ hiện như thế này.')
  return 'Đã bật thông báo đẩy trên thiết bị này'
}

export async function disableWebPush(): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return 'Trình duyệt không hỗ trợ push'
  }
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (sub) {
    await unsubscribePush(sub.endpoint).catch(() => {})
    await sub.unsubscribe()
  }
  writeFlag(ENABLED_KEY, false)
  return 'Đã tắt thông báo đẩy'
}
