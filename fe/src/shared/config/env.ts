// Empty = same-origin. Local Vite proxies /auth|/api|/health → :8080 (needed for Google cookies).
const raw = import.meta.env.VITE_API_URL
export const env = {
  apiBaseUrl: raw === undefined ? '' : raw,
} as const
