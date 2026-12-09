import { Link } from 'react-router-dom'

import { routes } from '@/shared/config/routes'
import { SpinnerLabel } from '@/shared/ui/Spinner'

import type { AdminUserRow } from '../model/types'
import { AdminStatusChip } from './AdminStatusChip'

export function UsersTable({
  users,
  total,
  empty,
  onToggleBan,
  busyId,
}: {
  users: AdminUserRow[]
  total?: number
  empty?: string
  onToggleBan?: (user: AdminUserRow) => void
  busyId?: string | null
}) {
  return (
    <section className="rounded-xl bg-surface-lowest ring-1 ring-outline-variant/60">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-on-surface min-[900px]:text-base">
          Quản lý người dùng{total != null ? ` (${total.toLocaleString('vi-VN')})` : ''}
        </h2>
        <Link to={routes.adminUsers} className="text-xs font-semibold text-primary hover:underline">
          Phân quyền
        </Link>
      </header>
      {users.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-on-surface-variant">{empty ?? 'Chưa có người dùng.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead>
              <tr className="border-t border-outline-variant/50 text-[11px] font-medium text-on-surface-variant">
                <th className="px-4 py-2 font-medium">Tài khoản</th>
                <th className="px-4 py-2 font-medium">Nhóm</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
                {onToggleBan ? <th className="px-4 py-2 font-medium" /> : null}
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-outline-variant/40">
                  <td className="px-4 py-2.5">
                    <span className="block truncate font-medium text-on-surface">{user.name}</span>
                    <span className="block truncate text-[11px] text-on-surface-variant">{user.email}</span>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-on-surface">{user.groupCount}</td>
                  <td className="px-4 py-2.5">
                    <AdminStatusChip status={user.status === 'locked' ? 'locked' : 'active'} />
                  </td>
                  {onToggleBan ? (
                    <td className="px-4 py-2.5 text-right">
                      {user.isAdmin ? (
                        <span className="text-[11px] font-medium text-primary">Admin</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === user.id}
                          onClick={() => onToggleBan(user)}
                          className="text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                        >
                          <SpinnerLabel
                            loading={busyId === user.id}
                            label={user.status === 'locked' ? 'Mở khóa' : 'Tạm khóa'}
                            loadingLabel="Đang xử lý…"
                          />
                        </button>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
