import { env } from '@/shared/config/env'

const LAST_ID_KEY = 'chial.sse.lastEventId'

export function eventStreamUrl() {
  const base = `${env.apiBaseUrl.replace(/\/$/, '')}/api/v1/events`
  let last = ''
  try {
    last = sessionStorage.getItem(LAST_ID_KEY) ?? ''
  } catch {
    // ignore
  }
  if (!last) return base
  return `${base}?lastEventId=${encodeURIComponent(last)}`
}

export function rememberSseEventId(event: MessageEvent) {
  if (!event.lastEventId) return
  try {
    sessionStorage.setItem(LAST_ID_KEY, event.lastEventId)
  } catch {
    // ignore
  }
}
