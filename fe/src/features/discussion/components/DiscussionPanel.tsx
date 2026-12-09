import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query'

import { ApiError } from '@/shared/api/client'
import { listMessages, sendMessage, signalTyping, type GroupMessageDTO } from '@/features/discussion/api/messages'
import { MentionInput } from '@/features/discussion/components/MentionInput'
import { MessageBubble } from '@/features/discussion/components/MessageBubble'
import {
  appendMessagePage,
  flattenMessagePages,
  replaceTempMessage,
  type MessagePage,
} from '@/features/discussion/lib/message-cache'
import {
  EMPTY_TYPING_PEERS,
  formatTypingLabel,
  useTypingStore,
} from '@/features/discussion/stores/typing-store'
import {
  activeMembers,
  type GroupWorkspaceContext,
} from '@/features/groups/components/workspace/workspace-context'
import { useKeyboardInset } from '@/shared/hooks/useKeyboardInset'
import { queryKeys } from '@/shared/api/query-keys'
import { useUiStore } from '@/shared/stores/ui-store'
import { BackLink } from '@/shared/ui/BackLink'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { routes } from '@/shared/config/routes'

export function DiscussionPanel() {
  const { groupId, group, members } = useOutletContext<GroupWorkspaceContext>()
  const chatMembers = activeMembers(members)
  const queryClient = useQueryClient()
  const scrollerRef = useRef<HTMLDivElement>(null)
  const topSentinelRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const prevScrollHeight = useRef(0)
  const [error, setError] = useState<string | null>(null)
  const myMemberId = members.find((m) => m.isMe)?.id ?? null
  const keyboardInset = useKeyboardInset()
  const composerFocused = useUiStore((s) => s.composerFocused)
  const liftComposer = composerFocused || keyboardInset > 0
  const typingPeers = useTypingStore((s) => s.byGroup[groupId] ?? EMPTY_TYPING_PEERS)
  const pruneTyping = useTypingStore((s) => s.prune)
  const typingLabel = useMemo(() => {
    const peers = myMemberId ? typingPeers.filter((p) => p.memberId !== myMemberId) : typingPeers
    return formatTypingLabel(peers)
  }, [typingPeers, myMemberId])

  useEffect(() => {
    const id = window.setInterval(() => pruneTyping(groupId), 1000)
    return () => window.clearInterval(id)
  }, [groupId, pruneTyping])

  const messagesQuery = useInfiniteQuery<
    MessagePage,
    Error,
    InfiniteData<MessagePage, string | undefined>,
    ReturnType<typeof queryKeys.messages>,
    string | undefined
  >({
    queryKey: queryKeys.messages(groupId),
    queryFn: ({ pageParam }) => listMessages(groupId, pageParam),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor || undefined,
    enabled: Boolean(groupId),
  })

  const messages = flattenMessagePages(messagesQuery.data)
  const hasOlder = Boolean(messagesQuery.hasNextPage)

  const mutation = useMutation({
    mutationFn: ({ body, mentionIds }: { body: string; mentionIds: string[] }) =>
      sendMessage(groupId, body, mentionIds),
    onMutate: async ({ body, mentionIds }) => {
      setError(null)
      await queryClient.cancelQueries({ queryKey: queryKeys.messages(groupId) })
      const prev = queryClient.getQueryData<InfiniteData<MessagePage, string | undefined>>(
        queryKeys.messages(groupId),
      )
      const optimistic: GroupMessageDTO = {
        id: `temp-${Date.now()}`,
        groupId,
        memberId: myMemberId ?? '',
        body,
        mentions: mentionIds,
        createdAt: new Date().toISOString(),
      }
      queryClient.setQueryData(queryKeys.messages(groupId), (old: typeof prev) =>
        appendMessagePage(old, optimistic),
      )
      stickToBottom.current = true
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKeys.messages(groupId), ctx.prev)
      setError(err instanceof ApiError ? err.message : 'Không gửi được tin.')
    },
    onSuccess: (msg) => {
      queryClient.setQueryData(queryKeys.messages(groupId), (old: InfiniteData<MessagePage, string | undefined> | undefined) =>
        replaceTempMessage(old, msg),
      )
    },
  })

  useEffect(() => {
    queryClient.setQueryData(queryKeys.discussionBadge(groupId), 0)
  }, [groupId, queryClient])

  function scrollToLatest(behavior: ScrollBehavior = 'auto') {
    const el = scrollerRef.current
    if (!el) return
    if (behavior === 'smooth') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      return
    }
    el.scrollTop = el.scrollHeight
  }

  // First paint / group switch → jump to newest (not top of history).
  useLayoutEffect(() => {
    if (messagesQuery.isLoading) return
    stickToBottom.current = true
    scrollToLatest('auto')
  }, [groupId, messagesQuery.isLoading, messagesQuery.isSuccess])

  useEffect(() => {
    if (!stickToBottom.current) return
    scrollToLatest('auto')
  }, [messages.length, typingLabel])

  // Keyboard open / panel resize — keep latest in view.
  useLayoutEffect(() => {
    if (!liftComposer || !stickToBottom.current) return
    scrollToLatest('auto')
  }, [liftComposer, keyboardInset])

  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el || prevScrollHeight.current === 0) return
    el.scrollTop = el.scrollHeight - prevScrollHeight.current
    prevScrollHeight.current = 0
  }, [messagesQuery.data?.pages.length])

  useEffect(() => {
    const root = scrollerRef.current
    const sentinel = topSentinelRef.current
    if (!root || !sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        if (!messagesQuery.hasNextPage || messagesQuery.isFetchingNextPage) return
        prevScrollHeight.current = root.scrollHeight
        stickToBottom.current = false
        void messagesQuery.fetchNextPage()
      },
      { root, rootMargin: '80px 0px 0px 0px', threshold: 0 },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [messagesQuery.hasNextPage, messagesQuery.isFetchingNextPage, messagesQuery.fetchNextPage, groupId])

  function onScroll() {
    const el = scrollerRef.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96
  }

  return (
    <div
      className={`mx-auto flex w-full max-w-[720px] flex-col px-4 py-4 min-[900px]:h-dvh min-[900px]:px-6 min-[900px]:py-6 ${
        liftComposer ? '' : 'h-[calc(100dvh-5.5rem)]'
      }`}
      style={
        liftComposer
          ? {
              height: `calc(100dvh - ${keyboardInset}px)`,
              paddingBottom: 8,
            }
          : undefined
      }
    >
      <header className={`shrink-0 min-[900px]:hidden ${liftComposer ? 'hidden' : ''}`}>
        <BackLink to={routes.group(groupId)} replace>
          {group.name}
        </BackLink>
        <h1 className="mt-2 font-display text-xl font-bold text-on-surface">Thảo luận</h1>
        <p className="mt-1 text-xs text-on-surface-variant">Nhắc bạn bè bằng @tag</p>
      </header>
      <header className="hidden shrink-0 min-[900px]:block">
        <h1 className="font-display text-[28px] font-bold tracking-[-0.25px] text-on-surface">Thảo luận</h1>
        <p className="mt-1 text-sm text-on-surface-variant">Nhắc bạn bè bằng @tag</p>
      </header>

      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="mt-4 min-h-0 flex-1 overflow-y-auto rounded-2xl bg-surface-lowest p-3 ring-1 ring-outline-variant/70 min-[900px]:p-4"
      >
        <div className="flex min-h-full flex-col justify-end">
          <div ref={topSentinelRef} />
          {hasOlder ? (
            <button
              type="button"
              disabled={messagesQuery.isFetchingNextPage}
              onClick={() => {
                const el = scrollerRef.current
                if (el) prevScrollHeight.current = el.scrollHeight
                stickToBottom.current = false
                void messagesQuery.fetchNextPage()
              }}
              className="mb-3 w-full rounded-lg py-1.5 text-center text-xs font-semibold text-primary disabled:text-on-surface-variant"
            >
              <SpinnerLabel
                loading={messagesQuery.isFetchingNextPage}
                label="Tải tin cũ hơn"
                loadingLabel="Đang tải tin cũ…"
              />
            </button>
          ) : null}

          {messagesQuery.isLoading ? (
            <p className="text-sm text-on-surface-variant">Đang tải tin nhắn…</p>
          ) : messages.length === 0 ? (
            <p className="text-sm text-on-surface-variant">
              Chưa có tin nhắn nào, mời bạn mở lòng để được đáp lại
            </p>
          ) : (
            <ul className="space-y-3">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} members={members} myMemberId={myMemberId} />
              ))}
            </ul>
          )}
          {typingLabel ? (
            <p className="mt-3 text-xs text-on-surface-variant" aria-live="polite">
              {typingLabel}
            </p>
          ) : null}
          <div ref={bottomRef} />
        </div>
      </div>

      {error ? (
        <p className="mt-2 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">{error}</p>
      ) : null}

      <div
        className="mt-3 shrink-0 bg-background pt-1"
        style={
          liftComposer && keyboardInset > 0
            ? { paddingBottom: 'max(0px, env(safe-area-inset-bottom))' }
            : undefined
        }
      >
        <MentionInput
          members={chatMembers}
          myMemberId={myMemberId}
          sending={mutation.isPending}
          onSend={({ text, mentionIds }) => mutation.mutate({ body: text, mentionIds })}
          onTyping={() => {
            void signalTyping(groupId).catch(() => {})
          }}
        />
      </div>
    </div>
  )
}
