import type { AppShellContext } from '@/app/layouts/shell-context'
import type { GroupDTO } from '@/features/groups/api/groups'
import { activeMembers, type MemberDTO } from '@/features/members/api/members'
import type { SessionSummaryDTO } from '@/features/sessions/api/sessions'

export type GroupWorkspaceContext = AppShellContext & {
  groupId: string
  group: GroupDTO
  members: MemberDTO[]
  sessions: SessionSummaryDTO[]
}

export function memberName(members: MemberDTO[], id: string) {
  const m = members.find((row) => row.id === id)
  if (!m) return 'Thành viên'
  return m.isMe ? `${m.nickname} (Bạn)` : m.nickname
}

export function memberById(members: MemberDTO[], id: string) {
  return members.find((row) => row.id === id) ?? null
}

export { activeMembers }
