import { useEffect } from 'react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'

import type { GroupMessageDTO } from '@/features/discussion/api/messages'
import { appendMessagePage, type MessagePage } from '@/features/discussion/lib/message-cache'
import { useTypingStore } from '@/features/discussion/stores/typing-store'
import { eventStreamUrl, rememberSseEventId } from '@/shared/lib/sse'
import { queryKeys } from '@/shared/api/query-keys'

type MessageCreatedEvent = {
  messageId: string
  groupId: string
  memberId: string
  body: string
  mentions: string[]
  createdAt: string
}

type MessageTypingEvent = {
  groupId: string
  memberId: string
  nickname: string
}

export function useGroupEvents(enabled: boolean) {
  const queryClient = useQueryClient()
  const setTyping = useTypingStore((s) => s.setTyping)
  const clearMember = useTypingStore((s) => s.clearMember)

  useEffect(() => {
    if (!enabled) return

    const source = new EventSource(eventStreamUrl(), { withCredentials: true })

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
      } catch {
        // ignore malformed events
      }
    }

    const onTyping = (event: MessageEvent) => {
      rememberSseEventId(event)
      try {
        const data = JSON.parse(event.data) as MessageTypingEvent
        if (!data.groupId || !data.memberId) return
        setTyping(data.groupId, data.memberId, data.nickname || 'Thành viên')
      } catch {
        // ignore
      }
    }

    source.addEventListener('message.created', onMessageCreated)
    source.addEventListener('message.typing', onTyping)
    return () => {
      source.removeEventListener('message.created', onMessageCreated)
      source.removeEventListener('message.typing', onTyping)
      source.close()
    }
  }, [enabled, queryClient, setTyping, clearMember])
}
