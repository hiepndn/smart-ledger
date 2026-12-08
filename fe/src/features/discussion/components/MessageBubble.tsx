import type { ReactNode } from 'react'

import type { MemberDTO } from '@/features/members/api/members'
import type { GroupMessageDTO } from '@/features/discussion/api/messages'

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function renderBody(
  body: string,
  mentions: string[],
  members: MemberDTO[],
  myMemberId: string | null,
  mine: boolean,
) {
  const nickById = new Map(members.map((m) => [m.id, m.nickname]))
  const tokens = mentions
    .map((id) => ({ id, nick: nickById.get(id) }))
    .filter((row): row is { id: string; nick: string } => Boolean(row.nick))
    .sort((a, b) => b.nick.length - a.nick.length)

  if (tokens.length === 0) return body

  const pattern = new RegExp(`(${tokens.map((t) => escapeRegExp(`@${t.nick}`)).join('|')})`, 'g')
  const parts = body.split(pattern)
  const out: ReactNode[] = []
  parts.forEach((part, index) => {
    const hit = tokens.find((t) => `@${t.nick}` === part)
    if (!hit) {
      out.push(part)
      return
    }
    if (hit.id === myMemberId) {
      out.push(
        <mark key={`${hit.id}-${index}`} className="rounded bg-warning-container/80 px-0.5 text-on-warning-container">
          @{hit.nick}
        </mark>,
      )
      return
    }
    out.push(
      <span
        key={`${hit.id}-${index}`}
        className={
          mine
            ? 'rounded bg-white/20 px-1 font-semibold text-on-primary'
            : 'font-semibold text-primary'
        }
      >
        @{hit.nick}
      </span>,
    )
  })
  return out
}

export function MessageBubble({
  message,
  members,
  myMemberId,
}: {
  message: GroupMessageDTO
  members: MemberDTO[]
  myMemberId: string | null
}) {
  const author = members.find((m) => m.id === message.memberId)
  const mine = Boolean(myMemberId && message.memberId === myMemberId)
  const mentionedMe = Boolean(myMemberId && message.mentions.includes(myMemberId))

  return (
    <li
      className={`flex flex-col gap-0.5 ${mine ? 'items-end' : 'items-start'} ${
        mentionedMe ? 'rounded-xl bg-warning-container/25 px-2 py-1.5' : ''
      }`}
    >
      <p className="text-[11px] font-medium text-on-surface-variant">
        {author?.nickname ?? 'Thành viên'}
        {mine ? ' (Bạn)' : ''}
      </p>
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words ${
          mine
            ? 'bg-primary text-on-primary'
            : 'bg-surface-low text-on-surface ring-1 ring-outline-variant/60'
        }`}
      >
        {renderBody(message.body, message.mentions, members, myMemberId, mine)}
      </div>
    </li>
  )
}
