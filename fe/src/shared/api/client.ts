import { env } from '@/shared/config/env'
import {
  clearPersistedSession,
  persistSession,
  readPersistedAccess,
  readPersistedRefresh,
} from '@/features/auth/lib/session-persist'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  /** Skip 401 → refresh → retry (used by /auth/refresh itself). */
  skipAuthRefresh?: boolean
}

const CSRF_COOKIE = 'csrf_token'
const CSRF_HEADER = 'X-CSRF-Token'

function resolveUrl(path: string) {
  if (path.startsWith('http://') || path.startsWith('https://')) return path
  const base = env.apiBaseUrl.replace(/\/$/, '')
  return `${base}${path}`
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined
  const prefix = `${name}=`
  const parts = document.cookie.split('; ')
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length))
    }
  }
  return undefined
}

function isMutating(method?: string) {
  const verb = (method ?? 'GET').toUpperCase()
  return verb !== 'GET' && verb !== 'HEAD' && verb !== 'OPTIONS'
}

function headersToRecord(headers?: HeadersInit): Record<string, string> {
  if (!headers) return {}
  if (headers instanceof Headers) {
    const out: Record<string, string> = {}
    headers.forEach((value, key) => {
      out[key] = value
    })
    return out
  }
  if (Array.isArray(headers)) return Object.fromEntries(headers)
  return { ...headers }
}

function withAuth(method: string | undefined, headers?: HeadersInit): Record<string, string> {
  const out = headersToRecord(headers)
  if (isMutating(method)) {
    const csrf = readCookie(CSRF_COOKIE)
    if (csrf) out[CSRF_HEADER] = csrf
  }
  const access = readPersistedAccess()
  if (access) out.Authorization = `Bearer ${access}`
  return out
}

type TokenBody = { accessToken?: string; refreshToken?: string }

function persistTokensFromBody(data: TokenBody) {
  persistSession({
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  })
}

let refreshPromise: Promise<boolean> | null = null

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const stored = readPersistedRefresh()
        const response = await fetch(resolveUrl('/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: withAuth('POST', { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ refreshToken: stored ?? '' }),
        })
        if (!response.ok) {
          if (response.status === 401 && stored) clearPersistedSession()
          return false
        }
        try {
          persistTokensFromBody((await response.json()) as TokenBody)
        } catch {
          // ignore parse
        }
        return true
      } catch {
        return false
      } finally {
        refreshPromise = null
      }
    })()
  }
  return refreshPromise
}

/** Soft refresh for PWA cold start — keeps long-lived refresh cookie warm. */
export function refreshSession(): Promise<boolean> {
  return tryRefreshSession()
}

async function parseError(response: Response): Promise<ApiError> {
  let message = response.statusText
  try {
    const data = (await response.json()) as { error?: string }
    if (data.error) message = data.error
  } catch {
    // ignore parse errors
  }
  return new ApiError(message, response.status)
}

export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, skipAuthRefresh, ...rest } = options
  const build = (): RequestInit => ({
    credentials: 'include',
    ...rest,
    headers: withAuth(rest.method, {
      'Content-Type': 'application/json',
      ...headersToRecord(headers),
    }),
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const response = await fetch(resolveUrl(path), build())

  if (response.status === 401 && !skipAuthRefresh) {
    const refreshed = await tryRefreshSession()
    if (refreshed) {
      const retry = await fetch(resolveUrl(path), build())
      if (!retry.ok) throw await parseError(retry)
      if (retry.status === 204) return undefined as T
      const data = (await retry.json()) as T
      persistTokensFromBody(data as TokenBody)
      return data
    }
  }

  if (!response.ok) {
    throw await parseError(response)
  }

  if (response.status === 204) {
    return undefined as T
  }

  const data = (await response.json()) as T
  persistTokensFromBody(data as TokenBody)
  return data
}

/** Multipart / raw fetch with the same 401 → refresh → retry behavior. */
export async function apiFetch(path: string, init: RequestInit = {}, skipAuthRefresh = false): Promise<Response> {
  const build = (): RequestInit => ({
    credentials: 'include',
    ...init,
    headers: withAuth(init.method, init.headers),
  })

  const response = await fetch(resolveUrl(path), build())

  if (response.status === 401 && !skipAuthRefresh) {
    const refreshed = await tryRefreshSession()
    if (refreshed) {
      return fetch(resolveUrl(path), build())
    }
  }

  return response
}
