import { apiClient } from '@/shared/api/client'

import type { AdminGroupRow, AdminOverview, AdminUserRow } from '../model/types'

export function fetchAdminOverview(q = '') {
  const suffix = q ? `?q=${encodeURIComponent(q)}` : ''
  return apiClient<AdminOverview>(`/api/v1/admin/overview${suffix}`)
}

export function fetchAdminGroups(q = '') {
  const suffix = q ? `?q=${encodeURIComponent(q)}&limit=50` : '?limit=50'
  return apiClient<{ groups: AdminGroupRow[]; total: number }>(`/api/v1/admin/groups${suffix}`)
}

export function fetchAdminUsers(q = '') {
  const suffix = q ? `?q=${encodeURIComponent(q)}&limit=50` : '?limit=50'
  return apiClient<{ users: AdminUserRow[]; total: number }>(`/api/v1/admin/users${suffix}`)
}

export function banAdminUser(userId: string) {
  return apiClient<{ message: string }>(`/api/v1/admin/users/${userId}/ban`, { method: 'POST' })
}

export function unbanAdminUser(userId: string) {
  return apiClient<{ message: string }>(`/api/v1/admin/users/${userId}/unban`, { method: 'POST' })
}
