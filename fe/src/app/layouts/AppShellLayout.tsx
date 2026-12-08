import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { ApiError } from '@/shared/api/client'
import { fetchMe, logout, type Me } from '@/features/auth/api/session'
import { UserChip } from '@/features/auth/components/UserChip'
import { fetchUnreadCount, NotificationToasts, useNotificationEvents } from '@/features/notifications'
import { BrandMark } from '@/shared/ui/BrandMark'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'

import type { AppShellContext } from './shell-context'

export function AppShellLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const inGroupWorkspace = /^\/groups\/(?!new(?:\/|$))/.test(pathname)
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)

  const unreadQuery = useQuery({
    queryKey: [...queryKeys.notifications, 'unread'],
    queryFn: fetchUnreadCount,
    enabled: !!me,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((user) => {
        if (!cancelled) setMe(user)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          navigate(routes.login, { replace: true })
          return
        }
        setMe(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [navigate])

  useNotificationEvents(Boolean(me))

  async function signOut() {
    try {
      await logout()
    } catch {
      // still leave
    }
    navigate(routes.login, { replace: true })
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-on-surface-variant">
        Đang tải…
      </div>
    )
  }

  if (!me) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-6 text-sm text-on-surface-variant">
        Không tải được phiên đăng nhập.
      </div>
    )
  }

  const unreadCount = unreadQuery.data?.unreadCount ?? 0
  const ctx: AppShellContext = { me, setMe, unreadCount, signOut }

  return (
    <div className="min-h-dvh bg-background text-on-background">
      {inGroupWorkspace ? null : (
        <header className="sticky top-0 z-20 hidden border-b border-outline-variant/50 bg-background min-[900px]:block">
          <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-6">
            <Link to={routes.home} aria-label="Về nhóm của bạn">
              <BrandMark tagline="Chia tiền thông minh" />
            </Link>
            <UserChip me={me} unreadCount={unreadCount} />
          </div>
        </header>
      )}
      <Outlet context={ctx} />
      <NotificationToasts />
    </div>
  )
}
