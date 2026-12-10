import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { fetchAdminOverview } from '@/features/admin/api/admin'
import { formatCompactCount } from '@/features/admin/lib/format'
import { ApiError, refreshSession } from '@/shared/api/client'
import { clearSessionCaches } from '@/shared/api/clear-session-cache'
import { fetchMe, logout, type Me } from '@/features/auth/api/session'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'
import { BrandMark } from '@/shared/ui/BrandMark'
import { PullToRefresh } from '@/shared/ui/PullToRefresh'
import { SpinnerLabel } from '@/shared/ui/Spinner'

import type { AdminShellContext } from './admin-context'

export function AdminLayout() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const [me, setMe] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const [signingOut, setSigningOut] = useState(false)
  const query = params.get('q') ?? ''

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((user) => {
        if (cancelled) return
        if (!user.isAdmin) {
          navigate(routes.home, { replace: true })
          return
        }
        setMe(user)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          clearSessionCaches(queryClient)
          setMe(null)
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
  }, [navigate, queryClient])

  const overviewQuery = useQuery({
    queryKey: queryKeys.adminOverview(''),
    queryFn: () => fetchAdminOverview(''),
    enabled: Boolean(me),
  })

  async function signOut() {
    if (signingOut) return
    setSigningOut(true)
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
      if (!user.isAdmin) {
        navigate(routes.home, { replace: true })
        return
      }
      setMe(user)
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

  function setQuery(value: string) {
    const next = new URLSearchParams(params)
    if (value.trim()) next.set('q', value)
    else next.delete('q')
    setParams(next, { replace: true })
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
        Không tải được phiên quản trị.
      </div>
    )
  }

  const ctx: AdminShellContext = { me, setMe, query, setQuery, signOut }
  const groupCount = overviewQuery.data?.groupCount ?? 0
  const userCount = overviewQuery.data?.userCount ?? 0
  const onlinePct =
    overviewQuery.data && overviewQuery.data.userCount > 0
      ? Math.max(0, Math.round((overviewQuery.data.online / overviewQuery.data.userCount) * 1000) / 10)
      : 0

  const tabs = [
    { to: routes.admin, label: 'Lưu lượng', end: true },
    { to: routes.adminGroups, label: `Nhóm (${formatCompactCount(groupCount)})` },
    { to: routes.adminUsers, label: `User (${formatCompactCount(userCount)})` },
  ]

  return (
    <div className="min-h-dvh bg-background text-on-background min-[900px]:grid min-[900px]:grid-cols-[240px_1fr]">
      <PullToRefresh onRefresh={refreshScreen} />
      <aside className="hidden min-h-dvh flex-col border-r border-outline-variant/50 bg-surface-low min-[900px]:flex">
        <div className="px-5 py-5">
          <Link to={routes.admin} aria-label="ChiaLẹ Admin">
            <BrandMark tagline="Bảng điều khiển" />
          </Link>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          <AdminNavLink to={routes.admin} end icon="chart">
            Lưu lượng & Tổng quan
          </AdminNavLink>
          <AdminNavLink to={routes.adminGroups} icon="groups" badge={formatCompactCount(groupCount)}>
            Quản lý nhóm
          </AdminNavLink>
          <AdminNavLink to={routes.adminUsers} icon="users" badge={formatCompactCount(userCount)}>
            Quản lý người dùng
          </AdminNavLink>
        </nav>
        <div className="border-t border-outline-variant/50 p-4">
          <Link
            to={routes.profile}
            className="flex items-center gap-2.5 rounded-xl bg-surface-lowest px-2.5 py-2 ring-1 ring-outline-variant/60"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-surface-variant text-[11px] font-bold text-primary">
              AD
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-on-surface">{me.name}</span>
              <span className="block truncate text-[11px] text-on-surface-variant">{me.email}</span>
            </span>
          </Link>
          <div className="mt-2 flex items-center justify-between gap-2 px-1">
            <Link to={routes.home} className="text-[11px] font-medium text-primary hover:underline">
              Về app người dùng
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void signOut()}
              className="text-[11px] font-semibold text-on-surface-variant hover:text-error disabled:opacity-60"
            >
              <SpinnerLabel loading={signingOut} label="Đăng xuất" loadingLabel="Đang thoát…" />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-outline-variant/50 bg-background px-4 py-3 min-[900px]:hidden">
          <div className="flex items-center justify-between gap-3">
            <BrandMark tagline="Admin" />
            <div className="flex shrink-0 items-center gap-3">
              <span className="text-[11px] font-medium text-success">{onlinePct}% online</span>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void signOut()}
                className="text-[12px] font-semibold text-primary disabled:opacity-60"
              >
                <SpinnerLabel loading={signingOut} label="Đăng xuất" loadingLabel="Đang thoát…" />
              </button>
            </div>
          </div>
          <label className="relative mt-3 block">
            <span className="sr-only">Tìm tên, email, mã nhóm</span>
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-on-surface-variant">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên, email, mã nhóm…"
              className="h-10 w-full rounded-lg bg-surface-lowest pr-3 pl-9 text-base text-on-surface outline-none ring-1 ring-outline-variant/70 placeholder:text-outline focus:ring-2 focus:ring-primary min-[900px]:text-sm"
            />
          </label>
          <nav className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-surface-container p-1">
            {tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `rounded-md px-2 py-1.5 text-center text-[11px] font-semibold ${
                    isActive ? 'bg-surface-lowest text-primary shadow-card' : 'text-on-surface-variant'
                  }`
                }
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <div className="hidden border-b border-outline-variant/40 px-6 py-4 min-[900px]:block">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-[22px] leading-7 font-bold tracking-[-0.15px] text-on-surface">
                {pathname === routes.adminGroups
                  ? 'Quản lý nhóm'
                  : pathname === routes.adminUsers
                    ? 'Quản lý người dùng'
                    : 'Quản trị hệ thống ChiaLẹ'}
              </h1>
              <p className="mt-1 text-sm text-on-surface-variant">
                Theo dõi lưu lượng truy cập, kiểm soát nhóm hoạt động và tài khoản người dùng.
              </p>
            </div>
            <label className="relative w-full max-w-xs">
              <span className="sr-only">Tìm tên, email, mã nhóm</span>
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-on-surface-variant">
                <SearchIcon />
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tên, email, mã nhóm…"
                className="h-10 w-full rounded-lg bg-surface-lowest pr-3 pl-9 text-base text-on-surface outline-none ring-1 ring-outline-variant/70 placeholder:text-outline focus:ring-2 focus:ring-primary min-[900px]:text-sm"
              />
            </label>
          </div>
        </div>

        <Outlet context={ctx} />
      </div>
    </div>
  )
}

function AdminNavLink({
  to,
  end,
  icon,
  badge,
  children,
}: {
  to: string
  end?: boolean
  icon: 'chart' | 'groups' | 'users'
  badge?: string
  children: string
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
          isActive ? 'bg-surface-variant text-primary' : 'text-on-surface hover:bg-surface-container'
        }`
      }
    >
      <NavIcon name={icon} />
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {badge ? <span className="text-[11px] text-on-surface-variant">{badge}</span> : null}
    </NavLink>
  )
}

function NavIcon({ name }: { name: 'chart' | 'groups' | 'users' }) {
  if (name === 'groups') {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden>
        <path
          d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM16.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM4 18.2c.6-2.2 2.4-3.7 4.5-3.7s3.9 1.5 4.5 3.7M13 14.8c.8-.5 1.8-.8 2.8-.8 2 0 3.7 1.2 4.3 3"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  if (name === 'users') {
    return (
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden>
        <path
          d="M12 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 12 11ZM5.5 19c.8-2.8 3.3-4.5 6.5-4.5s5.7 1.7 6.5 4.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" aria-hidden>
      <path d="M4 19V9M10 19V5M16 19v-6M22 19H2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="6.2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M16 16.5 20 20.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
