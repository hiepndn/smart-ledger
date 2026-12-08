import { NavLink } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { BrandMark } from '@/shared/ui/BrandMark'
import { UserChip } from '@/features/auth/components/UserChip'
import type { Me } from '@/features/auth/api/session'
import { routes } from '@/shared/config/routes'
import { BackLink } from '@/shared/ui/BackLink'
import { queryKeys } from '@/shared/api/query-keys'
import { useUiStore } from '@/shared/stores/ui-store'

const items = [
  {
    id: 'split',
    label: 'Chia tiền thông minh',
    short: 'Chia tiền',
    to: (id: string) => routes.group(id),
    end: true,
    icon: SplitIcon,
  },
  {
    id: 'discussion',
    label: 'Thảo luận',
    short: 'Thảo luận',
    to: (id: string) => routes.groupDiscussion(id),
    end: false,
    icon: ChatIcon,
  },
  {
    id: 'storage',
    label: 'Kho lưu trữ',
    short: 'Kho lưu trữ',
    to: (id: string) => routes.groupStorage(id),
    end: false,
    icon: FolderIcon,
  },
  {
    id: 'info',
    label: 'Thông tin nhóm',
    short: 'Thông tin',
    to: (id: string) => routes.groupInfo(id),
    end: false,
    icon: InfoIcon,
  },
] as const

function DiscussionDot({ groupId }: { groupId: string }) {
  const badge = useQuery({
    queryKey: queryKeys.discussionBadge(groupId),
    queryFn: async () => 0,
    initialData: 0,
    staleTime: Infinity,
  })
  if (!badge.data) return null
  return <span className="absolute top-1.5 right-2 size-1.5 rounded-full bg-error" aria-hidden />
}

export function GroupSidebar({
  groupId,
  groupName,
  me,
  unreadCount = 0,
}: {
  groupId: string
  groupName: string
  me: Me
  unreadCount?: number
}) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col border-r border-outline-variant/50 bg-surface-low px-4 py-5 min-[900px]:flex">
      <BrandMark tagline="Chia tiền thông minh" />
      <div className="mt-6">
        <BackLink to={routes.home}>Tất cả nhóm</BackLink>
      </div>
      <p className="mt-5 text-[11px] font-medium tracking-wide text-on-surface-variant uppercase">
        Đang mở nhóm
      </p>
      <p className="mt-1 truncate font-display text-sm font-semibold text-on-surface">{groupName}</p>

      <nav className="mt-6 flex flex-1 flex-col gap-1">
        {items.map((item) => (
          <NavLink
            key={item.id}
            to={item.to(groupId)}
            end={item.end}
            replace
            className={({ isActive }) =>
              `relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-100 ${
                isActive
                  ? 'bg-surface-variant text-primary'
                  : 'text-on-surface-variant hover:bg-surface-high hover:text-on-surface'
              }`
            }
          >
            <item.icon className="size-4 shrink-0" />
            {item.label}
            {item.id === 'discussion' ? <DiscussionDot groupId={groupId} /> : null}
          </NavLink>
        ))}
      </nav>

      <div className="mt-4">
        <UserChip me={me} unreadCount={unreadCount} />
      </div>
    </aside>
  )
}

export function GroupBottomNav({ groupId }: { groupId: string }) {
  const composerFocused = useUiStore((s) => s.composerFocused)
  if (composerFocused) return null

  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 min-[900px]:hidden"
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
    >
      <div className="liquid-glass pointer-events-auto mx-auto grid h-[58px] w-[min(440px,calc(100%-24px))] grid-cols-4 rounded-full p-1">
        {items.map((item) => (
          <NavLink
            key={item.id}
            to={item.to(groupId)}
            end={item.end}
            replace
            className={({ isActive }) =>
              `relative z-10 flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] leading-none font-medium transition-colors duration-150 ease-out ${
                isActive
                  ? 'bg-white/40 text-primary shadow-[inset_0_1px_0_rgb(255_255_255_/_0.75)]'
                  : 'text-on-surface-variant/85'
              }`
            }
          >
            <item.icon className="size-5 shrink-0" />
            <span className="max-w-full truncate px-0.5">{item.short}</span>
            {item.id === 'discussion' ? <DiscussionDot groupId={groupId} /> : null}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

function SplitIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden>
      <circle cx="8.2" cy="7.6" r="4.3" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8.2" cy="7.6" r="1.55" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M5.15 12.05a4.55 4.55 0 0 0 9.1 1.15 4.55 4.55 0 0 0-1.7-5.55"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ChatIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden>
      <path
        d="M10 3.6c3.9 0 7 2.7 7 6.1 0 3.4-3.1 6.1-7 6.1-.7 0-1.4-.08-2.1-.24L4.6 17l.7-2.6C4.1 13.3 3 11.6 3 9.7 3 6.3 6.1 3.6 10 3.6Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FolderIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden>
      <rect x="3.2" y="4.8" width="13.6" height="10.6" rx="3.2" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="7.4" cy="8.6" r="1.15" fill="currentColor" />
      <path
        d="M4.4 13.6 7.8 10.6l2.4 2 2.2-2.4 3.2 3.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function InfoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" aria-hidden>
      <circle cx="7.4" cy="7" r="2.15" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.6 15.4c.4-2.3 1.9-3.5 3.8-3.5s3.4 1.2 3.8 3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="13.4" cy="7.6" r="1.8" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12.2 12.2c1.5.25 2.8 1.2 3.2 3.2"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
