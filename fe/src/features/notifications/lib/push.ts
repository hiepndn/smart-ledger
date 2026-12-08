import { fetchVapidPublicKey, subscribePush, unsubscribePush } from '../api/notifications'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export async function enableWebPush(): Promise<string> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Trình duyệt không hỗ trợ thông báo đẩy')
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
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }))
  const json = sub.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    throw new Error('Không lấy được khóa đăng ký push')
  }
  await subscribePush({
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
  })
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
