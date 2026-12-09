import { useEffect, useRef } from 'react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'

import type { GroupMessageDTO } from '@/features/discussion/api/messages'
import { appendMessagePage, type MessagePage } from '@/features/discussion/lib/message-cache'
import { useTypingStore } from '@/features/discussion/stores/typing-store'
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
    case 'GROUP_INVITE':
      return 'Bạn được mời vào nhóm'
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
  // Still toast on the inbox page — iOS hides OS banners while the PWA is open.
  if (link && pathname === link) return false
  return true
}

type MessageCreatedEvent = {
  messageId: string
  groupId: string
  memberId: string
  nickname?: string
  body: string
  mentions: string[]
  createdAt: string
}

type MessageTypingEvent = {
  groupId: string
  memberId: string
  nickname: string
}

export function useNotificationEvents(enabled: boolean) {
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname
  const navigate = useNavigate()
  const pushToast = useToastStore((s) => s.push)
  const setTyping = useTypingStore((s) => s.setTyping)
  const clearMember = useTypingStore((s) => s.clearMember)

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
      const link =
        data.type === 'GROUP_INVITE'
          ? routes.notifications
          : asString(payload.link) || null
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

    const onMessageCreated = (event: MessageEvent) => {
      rememberSseEventId(event)
      try {
        const data = JSON.parse(event.data) as MessageCreatedEvent
        if (!data.groupId || !data.messageId) return
        clearMember(data.groupId, data.memberId)
        const next: GroupMessageDTO = {
          id: data.messageId,
          groupId: data.groupId,
          memberId: data.memberId,
          body: data.body,
          mentions: data.mentions ?? [],
          createdAt: data.createdAt,
        }
        queryClient.setQueryData<InfiniteData<MessagePage, string | undefined>>(
          queryKeys.messages(data.groupId),
          (prev) => appendMessagePage(prev, next),
        )
        queryClient.setQueryData<number>(queryKeys.discussionBadge(data.groupId), (n) => (n ?? 0) + 1)
        const members = queryClient.getQueryData<{ members: { id: string; isMe?: boolean }[] }>(
          queryKeys.members(data.groupId),
        )
        const mine = members?.members.some((m) => m.isMe && m.id === data.memberId)
        const link = `/groups/${data.groupId}/discussion`
        // A mention already notifies via notification.created. Toasting here too
        // is the second alert that appeared after the message showed up.
        if (!mine && data.mentions.length === 0 && shouldShowToast(pathnameRef.current, link)) {
          pushToast({
            id: `msg-${data.messageId}`,
            type: 'MENTION',
            title: data.nickname ? `${data.nickname} nhắn tin` : 'Tin nhắn mới',
            body: data.body,
            link,
          })
        }
      } catch {
        // ignore
      }
    }

    const onTyping = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as MessageTypingEvent
        if (!data.groupId || !data.memberId) return
        setTyping(data.groupId, data.memberId, data.nickname || 'Thành viên')
      } catch {
        // ignore
      }
    }

    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string; groupId?: string } | null
      if (!data || data.type !== 'chial.open') return
      const url = asString(data.url) || routes.notifications
      const groupId = asString(data.groupId) || groupIdFromLink(url)
      if (groupId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.messages(groupId) })
      }
      if (window.location.pathname !== url) navigate(url)
    }

    source.addEventListener('notification.created', onCreated)
    source.addEventListener('message.created', onMessageCreated)
    source.addEventListener('message.typing', onTyping)
    navigator.serviceWorker?.addEventListener('message', onSwMessage)
    return () => {
      source.removeEventListener('notification.created', onCreated)
      source.removeEventListener('message.created', onMessageCreated)
      source.removeEventListener('message.typing', onTyping)
      navigator.serviceWorker?.removeEventListener('message', onSwMessage)
      source.close()
    }
  }, [enabled, navigate, pushToast, queryClient, setTyping, clearMember])
}

function groupIdFromLink(link: string) {
  const match = link.match(/^\/groups\/([^/]+)\/discussion\/?$/)
  return match?.[1] ?? ''
}
