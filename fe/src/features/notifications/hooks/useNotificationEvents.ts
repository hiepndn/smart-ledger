import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'

import { queryKeys } from '@/shared/api/query-keys'
import { eventStreamUrl, rememberSseEventId } from '@/shared/lib/sse'
import { routes } from '@/shared/config/routes'

import type { NotificationDTO } from '../model/types'
import { useToastStore } from '../model/toast-store'

type NotificationCreatedEvent = {
  id: string
  type: string
  payload?: NotificationDTO['payload']
  createdAt?: string
  readAt?: string | null
  replayed?: boolean
}

type NotificationListCache = {
  notifications: NotificationDTO[]
  unreadCount: number
}

function asString(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : ''
}

function titleFor(type: string, payload: NotificationDTO['payload'] | undefined) {
  const title = asString(payload?.title)
  if (title) return title
  switch (type) {
    case 'DEBT_REMINDER':
      return 'Bạn có khoản cần chuyển'
    case 'MENTION':
      return 'Bạn được nhắc trong nhóm'
    case 'MEMBER_JOINED':
      return 'Thành viên mới'
    case 'EXPENSE_ADDED':
      return 'Khoản chi mới'
    case 'SETTLEMENT_CONFIRMED':
      return 'Đã xác nhận chuyển khoản'
    case 'SESSION_SETTLING':
      return 'Buổi đang chốt tiền'
    default:
      return 'Thông báo mới'
  }
}

function shouldShowToast(pathname: string, link: string | null) {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
  if (pathname === routes.notifications) return false
  if (link && pathname === link) return false
  return true
}

export function useNotificationEvents(enabled: boolean) {
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname
  const pushToast = useToastStore((s) => s.push)

  useEffect(() => {
    if (!enabled) return

    const source = new EventSource(eventStreamUrl(), { withCredentials: true })

    const onCreated = (event: MessageEvent) => {
      rememberSseEventId(event)
      let data: NotificationCreatedEvent
      try {
        data = JSON.parse(event.data) as NotificationCreatedEvent
      } catch {
        return
      }
      if (!data.id) return

      const payload = data.payload ?? {}
      const link = asString(payload.link) || null
      const createdAt = asString(data.createdAt) || new Date().toISOString()
      const readAt = asString(data.readAt) || null
      const incoming: NotificationDTO = {
        id: data.id,
        type: data.type,
        payload,
        readAt,
        createdAt,
      }

      const list = queryClient.getQueryData<NotificationListCache>(queryKeys.notifications)
      if (list?.notifications.some((n) => n.id === incoming.id)) return

      const unreadBump = incoming.readAt ? 0 : 1
      queryClient.setQueryData<NotificationListCache>(queryKeys.notifications, (prev) => {
        if (prev?.notifications.some((n) => n.id === incoming.id)) return prev
        if (!prev) {
          return { notifications: [incoming], unreadCount: unreadBump }
        }
        return {
          notifications: [incoming, ...prev.notifications],
          unreadCount: prev.unreadCount + unreadBump,
        }
      })
      if (unreadBump) {
        queryClient.setQueryData<{ unreadCount: number }>([...queryKeys.notifications, 'unread'], (prev) => ({
          unreadCount: (prev?.unreadCount ?? 0) + 1,
        }))
      }

      const groupId = payload.groupId
      if (!data.replayed && typeof groupId === 'string' && groupId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
        void queryClient.invalidateQueries({ queryKey: queryKeys.sessions(groupId) })
        void queryClient.invalidateQueries({ queryKey: queryKeys.groups })
      }

      if (!data.replayed && shouldShowToast(pathnameRef.current, link)) {
        pushToast({
          id: incoming.id,
          type: incoming.type,
          title: titleFor(incoming.type, payload),
          body: asString(payload.body),
          link,
        })
      }
    }

    source.addEventListener('notification.created', onCreated)
    source.addEventListener('message.created', rememberSseEventId)
    return () => {
      source.removeEventListener('notification.created', onCreated)
      source.removeEventListener('message.created', rememberSseEventId)
      source.close()
    }
  }, [enabled, pushToast, queryClient])
}
