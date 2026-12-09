import { useOutletContext } from 'react-router-dom'

import type { AppShellContext } from '@/app/layouts/shell-context'
import { CreateGroupForm } from '@/features/groups/components/CreateGroupForm'
import { UserChip } from '@/features/auth/components/UserChip'
import { BackLink } from '@/shared/ui/BackLink'
import { routes } from '@/shared/config/routes'

export function CreateGroupPage() {
  const { me, unreadCount } = useOutletContext<AppShellContext>()

  return (
    <div className="mx-auto w-full max-w-[520px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-8">
      <header className="flex items-center justify-between gap-3">
        <BackLink to={routes.home}>Nhóm của bạn</BackLink>
        <span className="min-[900px]:hidden">
          <UserChip me={me} unreadCount={unreadCount} />
        </span>
      </header>

      <h1 className="mt-5 font-display text-2xl font-bold tracking-[-0.2px] text-on-surface min-[900px]:mt-6 min-[900px]:text-[34px] min-[900px]:leading-10">
        Tạo nhóm mới
      </h1>
      <p className="mt-1 text-sm text-on-surface-variant">
        Đặt tên hội, thêm bạn bằng @username. Mặc định không làm tròn khi chia tiền.
      </p>

      <div className="mt-6 rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 sm:p-6">
        <CreateGroupForm />
      </div>
    </div>
  )
}
