const ACCESS_KEY = 'chial.session.access'
const REFRESH_KEY = 'chial.session.refresh'

function read(key: string): string | undefined {
  try {
    const v = localStorage.getItem(key)
    return v || undefined
  } catch {
    return undefined
  }
}

function write(key: string, token: string | undefined | null) {
  try {
    if (!token) {
      localStorage.removeItem(key)
      return
    }
    localStorage.setItem(key, token)
  } catch {
    // private mode / quota
  }
}

export function readPersistedAccess(): string | undefined {
  return read(ACCESS_KEY)
}

export function readPersistedRefresh(): string | undefined {
  return read(REFRESH_KEY)
}

export function persistAccess(token: string | undefined | null) {
  write(ACCESS_KEY, token)
}

export function persistRefresh(token: string | undefined | null) {
  write(REFRESH_KEY, token)
}

export function persistSession(tokens: {
  accessToken?: string | null
  refreshToken?: string | null
}) {
  if (tokens.accessToken) persistAccess(tokens.accessToken)
  if (tokens.refreshToken) persistRefresh(tokens.refreshToken)
}

export function hasRememberedSession() {
  return Boolean(readPersistedAccess() || readPersistedRefresh())
}

export function clearPersistedSession() {
  persistAccess(null)
  persistRefresh(null)
}
