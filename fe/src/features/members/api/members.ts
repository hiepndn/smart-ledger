import { apiClient } from '@/shared/api/client'
import type { OptimizationMode } from '@/features/sessions/api/sessions'

export type MemberDTO = {
  id: string
  userId: string
  nickname: string
  role: 'ADMIN' | 'MEMBER'
  status?: 'ACTIVE' | 'PENDING'
  isMe: boolean
  bankBin: string | null
  accountNo: string | null
  accountName: string | null
  qrUrl: string | null
}

export function isPendingMember(member: MemberDTO) {
  return member.status === 'PENDING'
}

export function activeMembers(members: MemberDTO[]) {
  return members.filter((m) => !isPendingMember(m))
}

export function listMembers(groupId: string) {
  return apiClient<{ members: MemberDTO[] }>(`/api/v1/groups/${groupId}/members`)
}

export function joinGroup(inviteCode: string) {
  return apiClient<{ id: string; name: string; inviteCode: string; roundingUnit: number }>(
    `/api/v1/groups/join`,
    { method: 'POST', body: { inviteCode } },
  )
}

export function addMemberByUsername(groupId: string, username: string) {
  return apiClient<MemberDTO>(`/api/v1/groups/${groupId}/members`, {
    method: 'POST',
    body: { username },
  })
}

export function acceptGroupInvite(groupId: string) {
  return apiClient<{ id: string; name: string; inviteCode: string; roundingUnit: number }>(
    `/api/v1/groups/${groupId}/invites/accept`,
    { method: 'POST' },
  )
}

export function declineGroupInvite(groupId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}/invites/decline`, { method: 'POST' })
}

export function leaveGroup(groupId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}/leave`, { method: 'POST' })
}

export function removeMember(groupId: string, memberId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}/members/${memberId}`, { method: 'DELETE' })
}

export function deleteGroup(groupId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}`, { method: 'DELETE' })
}

export function renameGroup(groupId: string, name: string) {
  return apiClient<{ id: string; name: string; inviteCode: string; roundingUnit: number }>(
    `/api/v1/groups/${groupId}`,
    { method: 'PATCH', body: { name } },
  )
}

export function updateGroupRounding(groupId: string, roundingUnit: number) {
  return apiClient<{
    id: string
    name: string
    inviteCode: string
    roundingUnit: number
    optimizationMode?: OptimizationMode
  }>(`/api/v1/groups/${groupId}`, { method: 'PATCH', body: { roundingUnit } })
}

export function updateGroupOptimizationMode(groupId: string, optimizationMode: OptimizationMode) {
  return apiClient<{
    id: string
    name: string
    inviteCode: string
    roundingUnit: number
    optimizationMode: OptimizationMode
  }>(`/api/v1/groups/${groupId}`, { method: 'PATCH', body: { optimizationMode } })
}
