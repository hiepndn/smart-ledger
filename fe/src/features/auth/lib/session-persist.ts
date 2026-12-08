const KEY = 'chial.session.refresh'

export function readPersistedRefresh(): string | undefined {
  try {
    const v = localStorage.getItem(KEY)
    return v || undefined
  } catch {
    return undefined
  }
}

export function persistRefresh(token: string | undefined | null) {
  try {
    if (!token) {
      localStorage.removeItem(KEY)
      return
    }
    localStorage.setItem(KEY, token)
  } catch {
    // private mode / quota
  }
}

export function clearPersistedRefresh() {
  persistRefresh(null)
}
