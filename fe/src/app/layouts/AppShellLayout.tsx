import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { ApiError, refreshSession } from '@/shared/api/client'
import { clearSessionCaches } from '@/shared/api/clear-session-cache'
import { fetchMe, logout, type Me } from '@/features/auth/api/session'
import { UserChip } from '@/features/auth/components/UserChip'
import {
  fetchUnreadCount,
  NotificationToasts,
  PushPrompt,
  syncWebPush,
  useNotificationEvents,
} from '@/features/notifications'
import { BrandMark } from '@/shared/ui/BrandMark'
import { PullToRefresh } from '@/shared/ui/PullToRefresh'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'
import { useUiStore } from '@/shared/stores/ui-store'

import type { AppShellContext } from './shell-context'

export function AppShellLayout() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const inGroupWorkspace = /^\/groups\/(?!new(?:\/|$))/.test(pathname)
  const composerFocused = useUiStore((s) => s.composerFocused)
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionError, setSessionError] = useState(false)

  const unreadQuery = useQuery({
    queryKey: [...queryKeys.notifications, 'unread'],
    queryFn: fetchUnreadCount,
    enabled: !!me,
    refetchInterval: 60_000,
  })

  useEffect(() => {
    let cancelled = false

    async function loadSession() {
      setSessionError(false)
      try {
        // PWA cold start: access cookie often expired; warm refresh first (CSRF-exempt).
        await refreshSession()
        const user = await fetchMe()
        if (!cancelled) {
          setMe(user)
          setLoading(false)
        }
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          clearSessionCaches(queryClient)
          setMe(null)
          navigate(routes.login, { replace: true })
          return
        }
        // Network / Render cold start — keep trying; do not treat as logout.
        setMe(null)
        setSessionError(true)
        setLoading(false)
      }
    }

    void loadSession()
    return () => {
      cancelled = true
    }
  }, [navigate, queryClient])

  // Resume after backgrounding / bfcache — skip while initial load still running.
  useEffect(() => {
    if (loading) return
    let busy = false
    async function resume() {
      if (busy || document.visibilityState !== 'visible') return
      busy = true
      try {
        await refreshSession()
        const user = await fetchMe()
        setMe((prev) => {
          if (prev && prev.id !== user.id) {
            clearSessionCaches(queryClient)
          }
          return user
        })
        setSessionError(false)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          clearSessionCaches(queryClient)
          setMe(null)
          navigate(routes.login, { replace: true })
        }
      } finally {
        busy = false
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'visible') void resume()
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) void resume()
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [navigate, loading, queryClient])

  useNotificationEvents(Boolean(me))

  useEffect(() => {
    if (!me?.id) return
    void syncWebPush()
  }, [me?.id])

  async function signOut() {
    try {
      await logout()
    } catch {
      // still leave
    }
    await queryClient.cancelQueries()
    clearSessionCaches(queryClient)
    setMe(null)
    navigate(routes.login, { replace: true })
  }

  async function refreshScreen() {
    try {
      await refreshSession()
    } catch {
      // still try me + queries
    }
    try {
      const user = await fetchMe()
      setMe((prev) => {
        if (prev && prev.id !== user.id) {
          clearSessionCaches(queryClient)
        }
        return user
      })
      setSessionError(false)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSessionCaches(queryClient)
        setMe(null)
        navigate(routes.login, { replace: true })
        return
      }
    }
    await queryClient.invalidateQueries()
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
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background px-6 text-sm text-on-surface-variant">
        <p>{sessionError ? 'Không kết nối được máy chủ.' : 'Không tải được phiên đăng nhập.'}</p>
        {sessionError ? (
          <button
            type="button"
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
            onClick={() => {
              setLoading(true)
              void fetchMe()
                .then((user) => {
                  setMe(user)
                  setSessionError(false)
                })
                .catch((error) => {
                  if (error instanceof ApiError && error.status === 401) {
                    clearSessionCaches(queryClient)
                    setMe(null)
                    navigate(routes.login, { replace: true })
                    return
                  }
                  setSessionError(true)
                })
                .finally(() => setLoading(false))
            }}
          >
            Thử lại
          </button>
        ) : null}
      </div>
    )
  }

  const unreadCount = unreadQuery.data?.unreadCount ?? 0
  const ctx: AppShellContext = { me, setMe, unreadCount, signOut }

  return (
    <div className="min-h-dvh bg-background text-on-background">
      <PullToRefresh disabled={composerFocused} onRefresh={refreshScreen} />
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
      <PushPrompt />
    </div>
  )
}
