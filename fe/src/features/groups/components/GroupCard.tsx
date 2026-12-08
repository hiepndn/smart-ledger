import { Link } from 'react-router-dom'

import { formatSignedDong } from '@/shared/lib/money'
import { routes } from '@/shared/config/routes'

import type { GroupSummary } from '../model/types'
import { GroupGlyph } from './GroupGlyph'
import { StatusChip } from './StatusChip'

export function GroupCard({ group }: { group: GroupSummary }) {
  const settled = group.netMinor === 0
  const receive = group.netMinor > 0
  const actionLabel = group.status === 'closed' ? 'Xem chi tiết' : 'Mở nhóm'

  return (
    <Link
      to={routes.group(group.id)}
      className="block rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 transition-colors duration-100 hover:bg-surface-low"
    >
      <div className="flex items-start gap-3">
        <GroupGlyph icon={group.icon} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base leading-6 font-semibold text-on-surface">
              {group.name}
            </h3>
            <StatusChip status={group.status} />
          </div>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {group.memberCount} thành viên · {group.sessionCount} buổi chơi
            <span className="hidden min-[900px]:inline"> · Mã {group.inviteCode}</span>
          </p>
        </div>
      </div>

      <p className="mt-3 text-sm text-on-surface-variant">
        {group.latestLabel}
        {group.latestDate ? (
          <>
            <span className="mx-1.5 text-outline">·</span>
            {group.latestDate}
          </>
        ) : null}
      </p>

      <div className="mt-2 flex items-end justify-between gap-3">
        <p
          className={`font-mono text-[15px] leading-5 font-semibold ${
            settled ? 'text-on-surface-variant' : receive ? 'text-success' : 'text-secondary'
          }`}
        >
          {settled ? (
            <span className="text-[11px] font-medium tracking-wide">Khớp 0đ</span>
          ) : (
            <>
              <span className="text-[11px] font-medium tracking-wide">
                {receive ? 'Nhận lại ' : 'Cần trả '}
              </span>
              {formatSignedDong(group.netMinor)}
            </>
          )}
        </p>
        <span className="text-xs font-semibold text-primary">{actionLabel} →</span>
      </div>
    </Link>
  )
}
