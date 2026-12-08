import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { AdminShellContext } from '@/app/layouts/admin-context'
import { banAdminUser, fetchAdminUsers, unbanAdminUser } from '@/features/admin/api/admin'
import { UsersTable } from '@/features/admin/components/UsersTable'
import type { AdminUserRow } from '@/features/admin/model/types'
import { queryKeys } from '@/shared/api/query-keys'

export function AdminUsersPage() {
  const { query } = useOutletContext<AdminShellContext>()
  const client = useQueryClient()
  const [busyId, setBusyId] = useState<string | null>(null)
  const usersQuery = useQuery({
    queryKey: queryKeys.adminUsers(query),
    queryFn: () => fetchAdminUsers(query),
  })

  const toggle = useMutation({
    mutationFn: async (user: AdminUserRow) => {
      if (user.status === 'locked') await unbanAdminUser(user.id)
      else await banAdminUser(user.id)
    },
    onMutate: (user) => setBusyId(user.id),
    onSettled: () => {
      setBusyId(null)
      void client.invalidateQueries({ queryKey: ['admin'] })
    },
  })

  if (usersQuery.isLoading) {
    return <p className="px-4 py-8 text-sm text-on-surface-variant min-[900px]:px-6">Đang tải người dùng…</p>
  }
  if (usersQuery.isError || !usersQuery.data) {
    return (
      <p className="px-4 py-8 text-sm text-on-surface-variant min-[900px]:px-6">Không tải được danh sách người dùng.</p>
    )
  }

  return (
    <div className="px-4 py-4 min-[900px]:px-6 min-[900px]:py-6">
      <UsersTable
        users={usersQuery.data.users}
        total={usersQuery.data.total}
        empty={query ? 'Không có tài khoản khớp tìm kiếm.' : 'Chưa có người dùng.'}
        busyId={busyId}
        onToggleBan={(user) => toggle.mutate(user)}
      />
    </div>
  )
}
