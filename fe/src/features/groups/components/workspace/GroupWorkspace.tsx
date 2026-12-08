import { Outlet, useOutletContext, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import type { AppShellContext } from '@/app/layouts/shell-context'
import { useGroupEvents } from '@/features/discussion/hooks/useGroupEvents'
import { getGroup } from '@/features/groups/api/groups'
import { listMembers } from '@/features/members/api/members'
import { listSessions } from '@/features/sessions/api/sessions'
import { queryKeys } from '@/shared/api/query-keys'
import { BackLink } from '@/shared/ui/BackLink'
import { routes } from '@/shared/config/routes'

import { useUiStore } from '@/shared/stores/ui-store'

import { GroupBottomNav, GroupSidebar } from './GroupNav'
import type { GroupWorkspaceContext } from './workspace-context'

export function GroupWorkspace() {
  const shell = useOutletContext<AppShellContext>()
  const { groupId = '' } = useParams()
  const composerFocused = useUiStore((s) => s.composerFocused)
  useGroupEvents(Boolean(groupId))

  const groupQuery = useQuery({
    queryKey: queryKeys.group(groupId),
    queryFn: () => getGroup(groupId),
    enabled: Boolean(groupId),
  })
  const membersQuery = useQuery({
    queryKey: queryKeys.members(groupId),
    queryFn: () => listMembers(groupId),
    enabled: Boolean(groupId),
  })
  const sessionsQuery = useQuery({
    queryKey: queryKeys.sessions(groupId),
    queryFn: () => listSessions(groupId),
    enabled: Boolean(groupId),
  })

  if (groupQuery.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-on-surface-variant">
        Đang tải nhóm…
      </div>
    )
  }

  if (groupQuery.isError || !groupQuery.data) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-6">
        <BackLink to={routes.home}>Nhóm của bạn</BackLink>
        <p className="mt-6 text-sm text-on-surface-variant">Không tìm thấy nhóm này.</p>
      </div>
    )
  }

  const ctx: GroupWorkspaceContext = {
    ...shell,
    groupId,
    group: groupQuery.data,
    members: membersQuery.data?.members ?? [],
    sessions: sessionsQuery.data?.sessions ?? [],
  }

  return (
    <div className="min-h-dvh bg-background min-[900px]:flex">
      <GroupSidebar
        groupId={groupId}
        groupName={groupQuery.data.name}
        me={shell.me}
        unreadCount={shell.unreadCount}
      />
      <div className={`min-w-0 flex-1 min-[900px]:pb-0 ${composerFocused ? 'pb-0' : 'pb-24'}`}>
        <Outlet context={ctx} />
      </div>
      <GroupBottomNav groupId={groupId} />
    </div>
  )
}
