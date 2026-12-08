import { useEffect } from 'react'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'

import type { GroupMessageDTO } from '@/features/discussion/api/messages'
import { appendMessagePage, type MessagePage } from '@/features/discussion/lib/message-cache'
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

export function useGroupEvents(enabled: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!enabled) return

    const source = new EventSource(eventStreamUrl(), { withCredentials: true })

    const onMessageCreated = (event: MessageEvent) => {
      rememberSseEventId(event)
      try {
        const data = JSON.parse(event.data) as MessageCreatedEvent
        if (!data.groupId || !data.messageId) return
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

    source.addEventListener('message.created', onMessageCreated)
    return () => {
      source.removeEventListener('message.created', onMessageCreated)
      source.close()
    }
  }, [enabled, queryClient])
}
