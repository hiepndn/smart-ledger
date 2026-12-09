import type { QueryClient } from '@tanstack/react-query'

const SSE_LAST_ID_KEY = 'chial.sse.lastEventId'

/** Drop in-memory caches when switching accounts (logout / login). */
export function clearSessionCaches(queryClient: QueryClient) {
  queryClient.clear()
  try {
    sessionStorage.removeItem(SSE_LAST_ID_KEY)
  } catch {
    // ignore
  }
}
