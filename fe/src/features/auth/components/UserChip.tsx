import { Link } from 'react-router-dom'

import { initials } from '@/shared/lib/initials'
import { routes } from '@/shared/config/routes'
import type { Me } from '../api/session'

export function UserChip({ me, unreadCount = 0 }: { me: Me; unreadCount?: number }) {
  return (
    <div className="inline-flex items-center gap-2">
      <Link
        to={routes.notifications}
        aria-label={unreadCount > 0 ? `Hộp thư, ${unreadCount} chưa đọc` : 'Hộp thư'}
        className="relative inline-flex size-9 items-center justify-center rounded-full bg-surface-lowest text-on-surface ring-1 ring-outline-variant/80"
      >
        <BellIcon />
        {unreadCount > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-on-primary">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </Link>
      <Link
        to={routes.profile}
        className="inline-flex items-center gap-2 rounded-full bg-surface-lowest py-1 pr-3 pl-1 ring-1 ring-outline-variant/80"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-surface-variant text-xs font-semibold text-primary">
          {initials(me.name)}
        </span>
        <span className="max-w-[10ch] truncate text-sm font-medium text-on-surface min-[900px]:max-w-[16ch]">
          {me.name}
        </span>
      </Link>
    </div>
  )
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" aria-hidden>
      <path
        d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 3.2 1.2 4.6 1.8 5.2H4.7c.6-.6 1.8-2 1.8-5.2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M10 18.2a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
