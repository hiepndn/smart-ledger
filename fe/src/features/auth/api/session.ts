import { ApiError, apiClient, apiFetch } from '@/shared/api/client'

export type Me = {
  id: string
  email: string
  username: string
  name: string
  avatarUrl: string | null
  bankBin: string | null
  accountNo: string | null
  accountName: string | null
  hasPassword: boolean
  emailVerified: boolean
  debtReminderIntervalHours: number
  qrUrl: string | null
  isAdmin?: boolean
}

export function fetchMe() {
  return apiClient<Me>('/auth/me')
}

export function login(body: { identifier: string; password: string }) {
  return apiClient<Me>('/auth/login', { method: 'POST', body })
}

export function register(body: {
  name: string
  email: string
  username: string
  password: string
}) {
  return apiClient<Me>('/auth/register', { method: 'POST', body })
}

export function logout() {
  return apiClient<{ message: string }>('/auth/logout', { method: 'POST' })
}

export function updateProfile(body: {
  name: string
  bankBin?: string | null
  accountNo?: string | null
  accountName?: string | null
  debtReminderIntervalHours?: number
}) {
  return apiClient<Me>('/auth/me', { method: 'PATCH', body })
}

export function changePassword(body: { currentPassword: string; newPassword: string }) {
  return apiClient<{ message: string }>('/auth/me/password', { method: 'POST', body })
}

export function forgotPassword(body: { email: string }) {
  return apiClient<{ message: string }>('/auth/forgot-password', { method: 'POST', body })
}

export function resetPassword(body: { token: string; password: string }) {
  return apiClient<{ message: string }>('/auth/reset-password', { method: 'POST', body })
}

const verifyEmailInflight = new Map<string, Promise<{ message: string }>>()

export function verifyEmail(body: { token: string }) {
  const token = body.token.trim()
  const existing = verifyEmailInflight.get(token)
  if (existing) return existing
  const req = apiClient<{ message: string }>('/auth/verify-email', { method: 'POST', body: { token } })
  verifyEmailInflight.set(token, req)
  return req
}

export function resendVerification() {
  return apiClient<{ message: string }>('/auth/resend-verification', { method: 'POST' })
}

export async function uploadPersonalQR(file: File) {
  const form = new FormData()
  form.append('file', file)
  const response = await apiFetch('/auth/me/qr', {
    method: 'POST',
    body: form,
  })
  if (!response.ok) {
    let message = response.statusText
    try {
      const data = (await response.json()) as { error?: string }
      if (data.error) message = data.error
    } catch {
      // ignore
    }
    throw new ApiError(message, response.status)
  }
  return (await response.json()) as Me
}
