import { env } from '@/shared/config/env'
import { readPersistedAccess } from '@/features/auth/lib/session-persist'

const LAST_ID_KEY = 'chial.sse.lastEventId'

export function eventStreamUrl() {
  const base = `${env.apiBaseUrl.replace(/\/$/, '')}/api/v1/events`
  const params = new URLSearchParams()
  try {
    const last = sessionStorage.getItem(LAST_ID_KEY) ?? ''
    if (last) params.set('lastEventId', last)
  } catch {
    // ignore
  }
  const access = readPersistedAccess()
  if (access) params.set('access_token', access)
  const qs = params.toString()
  return qs ? `${base}?${qs}` : base
}

export function rememberSseEventId(event: MessageEvent) {
  if (!event.lastEventId) return
  try {
    sessionStorage.setItem(LAST_ID_KEY, event.lastEventId)
  } catch {
    // ignore
  }
}

export function clearSseEventId() {
  try {
    sessionStorage.removeItem(LAST_ID_KEY)
  } catch {
    // ignore
  }
}
