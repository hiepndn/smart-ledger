import { useQuery } from '@tanstack/react-query'

import { Link } from 'react-router-dom'

import { BrandMark } from '@/shared/ui/BrandMark'
import { UserChip } from '@/features/auth/components/UserChip'
import type { Me } from '@/features/auth/api/session'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'

import { listGroups } from '../api/groups'
import { toSummary } from '../model/map'
import { BalancePair } from './BalancePair'
import { GroupCard } from './GroupCard'
import { useHomeActions } from './HomeActions'

export function GroupHome({ me, unreadCount = 0 }: { me: Me; unreadCount?: number }) {
  const actions = useHomeActions()
  const groupsQuery = useQuery({
    queryKey: queryKeys.groups,
    queryFn: listGroups,
  })

  const groups = (groupsQuery.data?.groups ?? []).map(toSummary)
  const receiveMinor = groups.reduce((sum, g) => sum + Math.max(0, g.netMinor), 0)
  const payMinor = groups.reduce((sum, g) => sum + Math.max(0, -g.netMinor), 0)

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pb-6 pt-4 min-[900px]:px-6 min-[900px]:py-8">
      <header className="flex items-center justify-between gap-3 min-[900px]:hidden">
        <BrandMark />
        <UserChip me={me} unreadCount={unreadCount} />
      </header>

      {me.isAdmin ? (
        <p className="mt-4 min-[900px]:mt-0">
          <Link to={routes.admin} className="text-sm font-semibold text-primary hover:underline">
            Mở bảng quản trị hệ thống
          </Link>
        </p>
      ) : null}

      <div className="mt-5 flex items-start justify-between gap-6 min-[900px]:mt-0">
        <div className="min-w-0">
          <h1 className="font-display text-2xl leading-8 font-bold tracking-[-0.2px] text-on-surface min-[900px]:text-[34px] min-[900px]:leading-10 min-[900px]:tracking-[-0.25px]">
            Nhóm của bạn
          </h1>
          <p className="mt-1 hidden max-w-[54ch] text-sm leading-6 text-on-surface-variant min-[900px]:block">
            Theo dõi số dư từng nhóm, tạo nhóm mới hoặc nhập mã mời.
          </p>
        </div>
        <div className="hidden shrink-0 min-[900px]:block">{actions.createButton}</div>
      </div>

      <div className="mt-4 min-[900px]:mt-6">
        <BalancePair
          receiveMinor={receiveMinor}
          payMinor={payMinor}
          joinSlot={actions.joinCard}
        />
      </div>

      <div className="mt-4 min-[900px]:hidden">
        <div className="grid grid-cols-1 gap-2.5">
          {actions.createButton}
          {actions.joinButton}
        </div>
        {actions.joinPanel}
      </div>

      <section className="mt-6 min-[900px]:mt-8">
        <h2 className="font-display text-base font-semibold text-on-surface min-[900px]:text-lg">
          <span className="min-[900px]:hidden">Đang tham gia</span>
          <span className="hidden min-[900px]:inline">
            Các nhóm đang tham gia ({groups.length})
          </span>
        </h2>
        {groupsQuery.isLoading ? (
          <p className="mt-4 text-sm text-on-surface-variant">Đang tải nhóm…</p>
        ) : groupsQuery.isError ? (
          <p className="mt-4 text-sm text-on-surface-variant">Không tải được danh sách nhóm.</p>
        ) : groups.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-surface-lowest px-4 py-6 text-sm text-on-surface-variant ring-1 ring-outline-variant/70">
            Chưa có nhóm nào. Tạo nhóm mới hoặc nhập mã mời từ bạn bè.
          </p>
        ) : (
          <ul className="mt-3 grid grid-cols-1 gap-3 min-[900px]:mt-4 min-[900px]:grid-cols-2 min-[900px]:gap-4 xl:grid-cols-3">
            {groups.map((group) => (
              <li key={group.id}>
                <GroupCard group={group} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
