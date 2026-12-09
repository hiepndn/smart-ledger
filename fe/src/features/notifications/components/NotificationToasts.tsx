import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'

import { markNotificationRead } from '../api/notifications'
import { useToastStore, type AppToast } from '../model/toast-store'

const AUTO_DISMISS_MS = 5000

export function NotificationToasts() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (toasts.length === 0 || paused) return
    const timers = toasts.map((toast) => window.setTimeout(() => dismiss(toast.id), AUTO_DISMISS_MS))
    return () => {
      for (const timer of timers) window.clearTimeout(timer)
    }
  }, [toasts, dismiss, paused])

  function openToast(toast: AppToast) {
    dismiss(toast.id)
    const link = toast.link?.startsWith('/') ? toast.link : routes.notifications
    const groupMatch = link.match(/^\/groups\/([^/]+)\/discussion\/?$/)
    if (groupMatch?.[1]) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.messages(groupMatch[1]) })
    }
    navigate(link)
    if (toast.id.startsWith('msg-')) return
    void markNotificationRead(toast.id)
      .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }))
      .catch(() => {})
  }

  if (toasts.length === 0) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[70] flex flex-col items-center gap-2 px-4 min-[900px]:top-20"
      aria-live="polite"
      aria-relevant="additions"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onOpen={() => void openToast(toast)} onDismiss={() => dismiss(toast.id)} />
      ))}
    </div>
  )
}

function ToastCard({
  toast,
  onOpen,
  onDismiss,
}: {
  toast: AppToast
  onOpen: () => void
  onDismiss: () => void
}) {
  const visual = visualForType(toast.type)

  return (
    <div
      role="status"
      className="chial-toast-in pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl bg-surface-lowest px-3.5 py-3 shadow-[0_8px_24px_rgb(27_28_26/0.16)] ring-1 ring-outline-variant/80"
    >
      <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ${visual.bg}`} aria-hidden>
        {visual.icon}
      </span>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className="font-display text-sm font-semibold leading-snug text-on-surface">{toast.title}</p>
        {toast.body ? (
          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-on-surface-variant">{toast.body}</p>
        ) : null}
        <p className="mt-1 text-[11px] font-medium text-primary">Mở</p>
      </button>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-0.5 shrink-0 rounded-md p-1 text-on-surface-variant hover:bg-surface-low hover:text-on-surface"
        aria-label="Đóng thông báo"
      >
        <CloseIcon />
      </button>
    </div>
  )
}

function visualForType(type: string): { bg: string; icon: ReactNode } {
  switch (type) {
    case 'SETTLEMENT_CONFIRMED':
      return {
        bg: 'bg-success-container text-on-success-container',
        icon: (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" strokeLinecap="round" />
          </svg>
        ),
      }
    case 'EXPENSE_ADDED':
      return {
        bg: 'bg-surface-variant text-primary',
        icon: (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 6h11M8 12h11M8 18h11M5 6h.01M5 12h.01M5 18h.01" strokeLinecap="round" />
          </svg>
        ),
      }
    case 'MENTION':
      return {
        bg: 'bg-surface-variant text-primary',
        icon: (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <path d="M16 12a4 4 0 1 1-1.5-3.1" strokeLinecap="round" />
            <path d="M16 8v4.2a1.8 1.8 0 0 0 3.2 1.1" strokeLinecap="round" />
          </svg>
        ),
      }
    case 'GROUP_INVITE':
    case 'MEMBER_JOINED':
      return {
        bg: 'bg-surface-high text-on-surface-variant',
        icon: (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="9" cy="8" r="3" />
            <path d="M3 19c0-2.8 2.7-5 6-5s6 2.2 6 5" strokeLinecap="round" />
            <path d="M19 8v6M16 11h6" strokeLinecap="round" />
          </svg>
        ),
      }
    default:
      return {
        bg: 'bg-surface-high text-on-surface-variant',
        icon: (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" strokeLinecap="round" />
            <path d="M10 19a2 2 0 0 0 4 0" strokeLinecap="round" />
          </svg>
        ),
      }
  }
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
    </svg>
  )
}
