import { useOutletContext } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import type { AdminShellContext } from '@/app/layouts/admin-context'
import { fetchAdminOverview } from '@/features/admin/api/admin'
import { GroupsTable } from '@/features/admin/components/GroupsTable'
import { KpiGrid } from '@/features/admin/components/KpiGrid'
import { TrafficChart } from '@/features/admin/components/TrafficChart'
import { UsersTable } from '@/features/admin/components/UsersTable'
import { queryKeys } from '@/shared/api/query-keys'

export function AdminOverviewPage() {
  const { query } = useOutletContext<AdminShellContext>()
  const overviewQuery = useQuery({
    queryKey: queryKeys.adminOverview(query),
    queryFn: () => fetchAdminOverview(query),
  })

  if (overviewQuery.isLoading) {
    return <p className="px-4 py-8 text-sm text-on-surface-variant min-[900px]:px-6">Đang tải bảng điều khiển…</p>
  }
  if (overviewQuery.isError || !overviewQuery.data) {
    return <p className="px-4 py-8 text-sm text-on-surface-variant min-[900px]:px-6">Không tải được số liệu quản trị.</p>
  }

  const data = overviewQuery.data

  return (
    <div className="space-y-4 px-4 py-4 min-[900px]:space-y-5 min-[900px]:px-6 min-[900px]:py-6">
      <div className="min-[900px]:hidden">
        <KpiGrid data={data} compact />
      </div>
      <div className="hidden min-[900px]:block">
        <KpiGrid data={data} />
      </div>
      <TrafficChart traffic={data.traffic} compact={false} />
      <div className="hidden grid-cols-2 gap-4 min-[900px]:grid">
        <GroupsTable groups={data.groups} total={data.groupCount} />
        <UsersTable users={data.users} total={data.userCount} />
      </div>
    </div>
  )
}
