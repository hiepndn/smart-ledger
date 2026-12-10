import { apiClient } from '@/shared/api/client'
import type { OptimizationMode } from '@/features/sessions/api/sessions'

export type GroupDTO = {
  id: string
  name: string
  inviteCode: string
  roundingUnit: number
  optimizationMode?: OptimizationMode
  memberCount: number
  sessionCount: number
  netMinor: number
}

export function listGroups() {
  return apiClient<{ groups: GroupDTO[] }>('/api/v1/groups')
}

export function getGroup(id: string) {
  return apiClient<GroupDTO>(`/api/v1/groups/${id}`)
}

export function createGroup(body: { name: string; roundingUnit: number }) {
  return apiClient<GroupDTO>('/api/v1/groups', { method: 'POST', body })
}
