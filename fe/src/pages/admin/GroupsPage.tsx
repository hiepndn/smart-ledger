import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import type { AdminShellContext } from '@/app/layouts/admin-context'
import { fetchAdminGroups } from '@/features/admin/api/admin'
import { GroupsTable } from '@/features/admin/components/GroupsTable'
import { queryKeys } from '@/shared/api/query-keys'

export function AdminGroupsPage() {
  const { query } = useOutletContext<AdminShellContext>()
  const groupsQuery = useQuery({
    queryKey: queryKeys.adminGroups(query),
    queryFn: () => fetchAdminGroups(query),
  })

  if (groupsQuery.isLoading) {
    return <p className="px-4 py-8 text-sm text-on-surface-variant min-[900px]:px-6">Đang tải nhóm…</p>
  }
  if (groupsQuery.isError || !groupsQuery.data) {
    return <p className="px-4 py-8 text-sm text-on-surface-variant min-[900px]:px-6">Không tải được danh sách nhóm.</p>
  }

  return (
    <div className="px-4 py-4 min-[900px]:px-6 min-[900px]:py-6">
      <GroupsTable
        groups={groupsQuery.data.groups}
        total={groupsQuery.data.total}
        empty={query ? 'Không có nhóm khớp tìm kiếm.' : 'Chưa có nhóm nào.'}
      />
    </div>
  )
}
