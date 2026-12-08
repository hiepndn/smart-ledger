import type { InfiniteData } from '@tanstack/react-query'

import type { GroupMessageDTO } from '@/features/discussion/api/messages'

export type MessagePage = {
  messages: GroupMessageDTO[]
  nextCursor: string | null
}

export function flattenMessagePages(data: InfiniteData<MessagePage, string | undefined> | undefined) {
  if (!data) return [] as GroupMessageDTO[]
  return [...data.pages].reverse().flatMap((page) => page.messages)
}

export function appendMessagePage(
  prev: InfiniteData<MessagePage, string | undefined> | undefined,
  msg: GroupMessageDTO,
): InfiniteData<MessagePage, string | undefined> {
  if (!prev || prev.pages.length === 0) {
    return {
      pages: [{ messages: [msg], nextCursor: null }],
      pageParams: [undefined],
    }
  }
  if (prev.pages.some((page) => page.messages.some((m) => m.id === msg.id))) {
    return prev
  }
  const pages = prev.pages.map((page, index) =>
    index === 0 ? { ...page, messages: [...page.messages, msg] } : page,
  )
  return { ...prev, pages }
}

export function replaceTempMessage(
  prev: InfiniteData<MessagePage, string | undefined> | undefined,
  msg: GroupMessageDTO,
): InfiniteData<MessagePage, string | undefined> {
  if (!prev) {
    return {
      pages: [{ messages: [msg], nextCursor: null }],
      pageParams: [undefined],
    }
  }
  const pages = prev.pages.map((page, index) => {
    if (index !== 0) return page
    const withoutTemp = page.messages.filter((m) => !m.id.startsWith('temp-') && m.id !== msg.id)
    return { ...page, messages: [...withoutTemp, msg] }
  })
  return { ...prev, pages }
}
