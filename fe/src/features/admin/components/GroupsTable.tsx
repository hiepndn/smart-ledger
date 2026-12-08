import { Link } from 'react-router-dom'

import { routes } from '@/shared/config/routes'

import type { AdminGroupRow } from '../model/types'
import { AdminStatusChip } from './AdminStatusChip'

export function GroupsTable({
  groups,
  total,
  empty,
}: {
  groups: AdminGroupRow[]
  total?: number
  empty?: string
}) {
  return (
    <section className="rounded-xl bg-surface-lowest ring-1 ring-outline-variant/60">
      <header className="flex items-center justify-between gap-3 px-4 py-3">
        <h2 className="font-display text-sm font-semibold text-on-surface min-[900px]:text-base">
          Quản lý nhóm{total != null ? ` (${total.toLocaleString('vi-VN')})` : ''}
        </h2>
        <Link to={routes.groupNew} className="text-xs font-semibold text-primary hover:underline">
          Mời nhóm
        </Link>
      </header>
      {groups.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-on-surface-variant">{empty ?? 'Chưa có nhóm.'}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead>
              <tr className="border-t border-outline-variant/50 text-[11px] font-medium text-on-surface-variant">
                <th className="px-4 py-2 font-medium">Nhóm / Mã mời</th>
                <th className="px-4 py-2 font-medium">Thành viên</th>
                <th className="px-4 py-2 font-medium">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <tr key={group.id} className="border-t border-outline-variant/40">
                  <td className="px-4 py-2.5">
                    <Link to={routes.group(group.id)} className="block min-w-0">
                      <span className="block truncate font-medium text-on-surface">{group.name}</span>
                      <span className="font-mono text-[11px] tracking-wide text-on-surface-variant uppercase">
                        {group.inviteCode}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-on-surface">{group.memberCount}</td>
                  <td className="px-4 py-2.5">
                    <AdminStatusChip status={group.status === 'warning' ? 'warning' : 'active'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
