import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'

import {
  IosPushGuideCard,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationDTO,
} from '@/features/notifications'
import { acceptGroupInvite, declineGroupInvite } from '@/features/members/api/members'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'
import { BackLink } from '@/shared/ui/BackLink'
import { Button } from '@/shared/ui/Button'
import { SpinnerLabel } from '@/shared/ui/Spinner'

type FilterTab = 'all' | 'unread' | 'money'

const MONEY_TYPES = new Set([
  'DEBT_REMINDER',
  'SETTLEMENT_CONFIRMED',
  'SESSION_SETTLING',
])

type NotificationListCache = {
  notifications: NotificationDTO[]
  unreadCount: number
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<FilterTab>('all')
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [inviteBusy, setInviteBusy] = useState<{ id: string; action: 'accept' | 'decline' } | null>(null)
  const [resolvedInvites, setResolvedInvites] = useState<Record<string, 'accept' | 'decline'>>({})
  const openingRef = useRef<string | null>(null)

  const listQuery = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: listNotifications,
  })

  const markOne = useMutation({
    mutationFn: markNotificationRead,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications })
      queryClient.setQueryData<NotificationListCache>(queryKeys.notifications, (prev) => {
        if (!prev) return prev
        const target = prev.notifications.find((n) => n.id === id)
        if (!target || target.readAt) return prev
        return {
          notifications: prev.notifications.map((n) =>
            n.id === id ? { ...n, readAt: new Date().toISOString() } : n,
          ),
          unreadCount: Math.max(0, prev.unreadCount - 1),
        }
      })
      queryClient.setQueryData<{ unreadCount: number }>([...queryKeys.notifications, 'unread'], (prev) => ({
        unreadCount: Math.max(0, (prev?.unreadCount ?? 1) - 1),
      }))
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
    },
  })

  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
    },
  })

  const items = listQuery.data?.notifications ?? []
  const unread = listQuery.data?.unreadCount ?? 0

  const filtered = useMemo(() => {
    if (tab === 'unread') return items.filter((n) => !n.readAt)
    if (tab === 'money') return items.filter((n) => MONEY_TYPES.has(n.type))
    return items
  }, [items, tab])

  const groups = useMemo(() => groupByDay(filtered), [filtered])

  function openItem(n: NotificationDTO) {
    if (n.type === 'GROUP_INVITE') {
      if (!n.readAt) markOne.mutate(n.id)
      return
    }
    if (openingRef.current) return
    openingRef.current = n.id
    setOpeningId(n.id)
    if (!n.readAt) markOne.mutate(n.id)
    const link = typeof n.payload.link === 'string' ? n.payload.link : null
    if (link?.startsWith('/')) {
      navigate(link)
      return
    }
    openingRef.current = null
    setOpeningId(null)
  }

  async function onInviteAction(n: NotificationDTO, action: 'accept' | 'decline') {
    const groupId = typeof n.payload.groupId === 'string' ? n.payload.groupId : ''
    if (!groupId || inviteBusy) return
    setInviteBusy({ id: n.id, action })
    try {
      if (action === 'accept') {
        await acceptGroupInvite(groupId)
        setResolvedInvites((prev) => ({ ...prev, [n.id]: 'accept' }))
        if (!n.readAt) markOne.mutate(n.id)
        await queryClient.invalidateQueries({ queryKey: queryKeys.groups })
        await queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
        navigate(routes.group(groupId))
        return
      }
      await declineGroupInvite(groupId)
      setResolvedInvites((prev) => ({ ...prev, [n.id]: 'decline' }))
      if (!n.readAt) markOne.mutate(n.id)
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không xử lý được lời mời.')
    } finally {
      setInviteBusy(null)
    }
  }

  function goBack() {
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate(routes.home)
  }

  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-8">
      <header className="flex items-center gap-3 min-[900px]:hidden">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 rounded-full bg-surface-lowest py-2 pr-3.5 pl-2.5 text-sm font-semibold text-primary ring-1 ring-outline-variant/80"
          aria-label="Quay lại"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden>
            <path
              d="M10 3.5 5.5 8 10 12.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Quay lại
        </button>
      </header>

      <div className="mt-4 flex items-center justify-between gap-3 min-[900px]:mt-0">
        <div className="min-w-0">
          <div className="mb-2 hidden min-[900px]:block">
            <BackLink to={routes.home}>Nhóm của bạn</BackLink>
          </div>
          <h1 className="min-w-0 font-display text-xl font-bold tracking-[-0.2px] text-on-surface min-[900px]:text-[28px] min-[900px]:leading-9">
            Hộp thư thông báo
          </h1>
        </div>
        {unread > 0 ? (
          <button
            type="button"
            disabled={markAll.isPending}
            onClick={() => markAll.mutate()}
            className="shrink-0 text-sm font-semibold text-primary disabled:opacity-50"
          >
            <SpinnerLabel loading={markAll.isPending} label="Đọc tất cả" loadingLabel="Đang đánh dấu…" />
          </button>
        ) : null}
      </div>

      <IosPushGuideCard />

      {/* py needed: overflow-x-auto also clips overflow-y, which shears pill bottoms */}
      <div className="mt-4 flex gap-2 overflow-x-auto py-1.5">
        <FilterChip active={tab === 'all'} onClick={() => setTab('all')}>
          Tất cả ({items.length})
        </FilterChip>
        <FilterChip active={tab === 'unread'} onClick={() => setTab('unread')}>
          Chưa đọc ({unread})
        </FilterChip>
        <FilterChip active={tab === 'money'} onClick={() => setTab('money')}>
          Chuyển tiền
        </FilterChip>
      </div>

      {listQuery.isLoading ? (
        <p className="mt-6 text-sm text-on-surface-variant">Đang tải…</p>
      ) : listQuery.isError ? (
        <p className="mt-6 text-sm text-on-surface-variant">Không tải được hộp thư.</p>
      ) : filtered.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-surface-lowest px-4 py-8 text-center text-sm text-on-surface-variant ring-1 ring-outline-variant/70">
          {tab === 'unread'
            ? 'Không còn thông báo chưa đọc.'
            : tab === 'money'
              ? 'Chưa có thông báo chuyển tiền.'
              : 'Chưa có thông báo.'}
        </p>
      ) : (
        <div className="mt-5 space-y-6">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="mb-3 text-[11px] font-semibold tracking-[0.08em] text-on-surface-variant uppercase">
                {group.label}
              </h2>
              <ul className="space-y-3">
                {group.items.map((n) => (
                  <li key={n.id}>
                    <NotificationCard
                      notification={n}
                      busy={openingId === n.id || inviteBusy?.id === n.id}
                      busyAction={inviteBusy?.id === n.id ? inviteBusy.action : undefined}
                      inviteResolved={resolvedInvites[n.id]}
                      onOpen={() => openItem(n)}
                      onAction={(actionId) => {
                        if (n.type === 'GROUP_INVITE' && (actionId === 'accept' || actionId === 'decline')) {
                          void onInviteAction(n, actionId)
                          return
                        }
                        openItem(n)
                      }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-sm font-semibold leading-none transition-colors ${
        active
          ? 'bg-surface-lowest text-primary shadow-sm ring-1 ring-outline-variant/70'
          : 'bg-surface-low text-on-surface-variant'
      }`}
    >
      {children}
    </button>
  )
}

function NotificationCard({
  notification: n,
  busy,
  busyAction,
  inviteResolved,
  onOpen,
  onAction,
}: {
  notification: NotificationDTO
  busy?: boolean
  busyAction?: 'accept' | 'decline'
  inviteResolved?: 'accept' | 'decline'
  onOpen: () => void
  onAction: (actionId: string) => void
}) {
  const unread = !n.readAt
  const title = typeof n.payload.title === 'string' ? n.payload.title : typeLabel(n.type)
  const body = typeof n.payload.body === 'string' ? n.payload.body : ''
  const groupName = typeof n.payload.groupName === 'string' ? n.payload.groupName : null
  const invitedBy = typeof n.payload.invitedBy === 'string' ? n.payload.invitedBy : null
  const meta =
    n.type === 'GROUP_INVITE'
      ? formatRelative(n.createdAt)
      : [groupName, formatRelative(n.createdAt)].filter(Boolean).join(' · ')
  const visual = visualForType(n.type)
  const actions = inviteResolved ? [] : actionsForType(n.type)
  const headline = headlineFor(n.type, title, groupName)
  const displayBody =
    n.type === 'GROUP_INVITE'
      ? inviteResolved === 'accept'
        ? 'Bạn đã tham gia nhóm'
        : inviteResolved === 'decline'
          ? 'Bạn đã từ chối lời mời'
          : invitedBy
            ? `${invitedBy} đã mời bạn`
            : body
      : body

  return (
    <article
      className={`rounded-2xl p-3.5 ${
        unread
          ? 'bg-surface-lowest ring-1 ring-primary/35'
          : 'bg-surface-low ring-1 ring-transparent'
      }`}
    >
      <button
        type="button"
        disabled={busy}
        onClick={onOpen}
        className="flex w-full items-start gap-3 text-left disabled:opacity-70"
      >
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-full ${visual.bg}`}
          aria-hidden
        >
          {visual.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="font-display text-[15px] font-semibold leading-snug text-on-surface">
              {headline}
            </span>
            {unread ? (
              <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Chưa đọc" />
            ) : null}
          </span>
          {displayBody ? (
            <span className="mt-1 block text-sm leading-snug text-on-surface-variant">{displayBody}</span>
          ) : null}
          <span className="mt-1.5 block text-[12px] text-on-surface-variant">{meta}</span>
        </span>
      </button>

      {actions.length > 0 ? (
        <div className={`mt-3 flex gap-2 ${actions.length === 1 ? '' : ''}`}>
          {actions.map((action) => (
            <Button
              key={action.id}
              type="button"
              variant={action.variant}
              loading={busy && busyAction === action.id}
              disabled={busy}
              className={actions.length === 1 ? 'w-full' : 'flex-1'}
              onClick={(e) => {
                e.stopPropagation()
                onAction(action.id)
              }}
            >
              {busy && busyAction === action.id
                ? action.id === 'accept'
                  ? 'Đang tham gia…'
                  : action.id === 'decline'
                    ? 'Đang từ chối…'
                    : 'Đang mở…'
                : action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </article>
  )
}

function headlineFor(type: string, title: string, groupName?: string | null) {
  if (type === 'DEBT_REMINDER') return 'Bạn có khoản cần chuyển'
  if (type === 'GROUP_INVITE') {
    return groupName ? `Bạn được mời vào nhóm ${groupName}` : title || 'Bạn được mời vào nhóm'
  }
  return title
}

function actionsForType(type: string): { id: string; label: string; variant: 'primary' | 'outline' }[] {
  switch (type) {
    case 'GROUP_INVITE':
      return [
        { id: 'decline', label: 'Từ chối', variant: 'outline' },
        { id: 'accept', label: 'Tham gia', variant: 'primary' },
      ]
    case 'DEBT_REMINDER':
    case 'SESSION_SETTLING':
      return [{ id: 'open', label: 'Mở QR & Chuyển', variant: 'outline' }]
    case 'SETTLEMENT_CONFIRMED':
      return [{ id: 'open', label: 'Xem buổi', variant: 'primary' }]
    case 'MENTION':
      return [{ id: 'open', label: 'Xem thảo luận', variant: 'outline' }]
    default:
      return []
  }
}

function visualForType(type: string): { bg: string; icon: ReactNode } {
  switch (type) {
    case 'SETTLEMENT_CONFIRMED':
      return {
        bg: 'bg-success-container text-on-success-container',
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="6" width="18" height="12" rx="2" />
            <path d="M3 10h18" />
          </svg>
        ),
      }
    case 'DEBT_REMINDER':
    case 'SESSION_SETTLING':
      return {
        bg: 'bg-warning-container text-on-warning-container',
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" strokeLinecap="round" />
          </svg>
        ),
      }
    case 'EXPENSE_ADDED':
      return {
        bg: 'bg-surface-variant text-primary',
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 6h11M8 12h11M8 18h11M5 6h.01M5 12h.01M5 18h.01" strokeLinecap="round" />
          </svg>
        ),
      }
    case 'GROUP_INVITE':
    case 'MEMBER_JOINED':
      return {
        bg: 'bg-surface-high text-on-surface-variant',
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="9" cy="8" r="3" />
            <path d="M3 19c0-2.8 2.7-5 6-5s6 2.2 6 5" strokeLinecap="round" />
            <path d="M19 8v6M16 11h6" strokeLinecap="round" />
          </svg>
        ),
      }
    case 'MENTION':
      return {
        bg: 'bg-surface-variant text-primary',
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M16 12a4 4 0 1 1-1.5-3.1" strokeLinecap="round" />
            <path d="M16 8v4.2a1.8 1.8 0 0 0 3.2 1.1" strokeLinecap="round" />
          </svg>
        ),
      }
    default:
      return {
        bg: 'bg-surface-high text-on-surface-variant',
        icon: (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" strokeLinecap="round" />
            <path d="M10 19a2 2 0 0 0 4 0" strokeLinecap="round" />
          </svg>
        ),
      }
  }
}

function typeLabel(type: string) {
  switch (type) {
    case 'DEBT_REMINDER':
      return 'Nhắc nợ'
    case 'MENTION':
      return 'Được nhắc tên'
    case 'GROUP_INVITE':
      return 'Lời mời nhóm'
    case 'MEMBER_JOINED':
      return 'Thành viên mới'
    case 'EXPENSE_ADDED':
      return 'Khoản chi mới'
    case 'SETTLEMENT_CONFIRMED':
      return 'Đã xác nhận chuyển khoản'
    case 'SESSION_SETTLING':
      return 'Đang chốt tiền'
    default:
      return 'Thông báo'
  }
}

function groupByDay(items: NotificationDTO[]) {
  const today = startOfDay(new Date())
  const todayItems: NotificationDTO[] = []
  const earlier: NotificationDTO[] = []
  for (const n of items) {
    const d = startOfDay(new Date(n.createdAt))
    if (d.getTime() === today.getTime()) todayItems.push(n)
    else earlier.push(n)
  }
  const out: { key: string; label: string; items: NotificationDTO[] }[] = []
  if (todayItems.length) {
    out.push({
      key: 'today',
      label: `Hôm nay • ${formatDayMonth(today)}`,
      items: todayItems,
    })
  }
  if (earlier.length) {
    out.push({ key: 'earlier', label: 'Trước đó', items: earlier })
  }
  return out
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function formatDayMonth(d: Date) {
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

function formatRelative(iso: string) {
  try {
    const then = new Date(iso).getTime()
    const now = Date.now()
    const diffSec = Math.max(0, Math.floor((now - then) / 1000))
    if (diffSec < 60) return 'Vừa xong'
    const mins = Math.floor(diffSec / 60)
    if (mins < 60) return `${mins} phút trước`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} giờ trước`
    const days = Math.floor(hours / 24)
    if (days < 7) return `${days} ngày trước`
    return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' }).format(new Date(iso))
  } catch {
    return iso
  }
}
