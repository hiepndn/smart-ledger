import { apiClient } from '@/shared/api/client'

export type GroupMessageDTO = {
  id: string
  groupId: string
  memberId: string
  body: string
  mentions: string[]
  createdAt: string
}

export function listMessages(groupId: string, before?: string) {
  const qs = before ? `?before=${encodeURIComponent(before)}` : ''
  return apiClient<{ messages: GroupMessageDTO[]; nextCursor: string | null }>(
    `/api/v1/groups/${groupId}/messages${qs}`,
  ).then((res) => ({
    ...res,
    nextCursor: res.nextCursor ? String(res.nextCursor) : null,
  }))
}

export function sendMessage(groupId: string, body: string, mentionIds: string[]) {
  return apiClient<GroupMessageDTO>(`/api/v1/groups/${groupId}/messages`, {
    method: 'POST',
    body: { body, mentionIds },
  })
}

/** Ephemeral signal — no body, 204. Failures are ignored by callers. */
export function signalTyping(groupId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}/typing`, { method: 'POST' })
}
