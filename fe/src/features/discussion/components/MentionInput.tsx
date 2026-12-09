import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

import type { MemberDTO } from '@/features/members/api/members'
import { initials } from '@/shared/lib/initials'
import { useUiStore } from '@/shared/stores/ui-store'

export type MentionDraft = {
  text: string
  mentionIds: string[]
}

const MENTION_AT = /(^|[\s\u00A0])@([^\s@]*)$/

function caretForMentionDetect(el: HTMLTextAreaElement | null, value: string, reported: number | null) {
  // Mobile soft keyboards often report selectionStart=0 during input/change.
  if (reported != null && reported > 0) return reported
  const live = el?.selectionStart
  if (live != null && live > 0) return live
  if (value.length > 0 && /(?:^|[\s\u00A0])@[^\s@]*$/.test(value)) return value.length
  return reported ?? live ?? value.length
}

export function MentionInput({
  members,
  myMemberId,
  disabled,
  sending,
  onSend,
  onTyping,
}: {
  members: MemberDTO[]
  myMemberId: string | null
  disabled?: boolean
  sending?: boolean
  onSend: (draft: MentionDraft) => void
  onTyping?: () => void
}) {
  const [text, setText] = useState('')
  const [mentionIds, setMentionIds] = useState<string[]>([])
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const setComposerFocused = useUiStore((s) => s.setComposerFocused)
  const typingTimer = useRef<number | null>(null)
  const typingCooldowned = useRef(false)

  function bumpTyping(value: string) {
    if (!onTyping || !value.trim()) return
    if (typingCooldowned.current) return
    typingCooldowned.current = true
    onTyping()
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      typingCooldowned.current = false
      typingTimer.current = null
    }, 700)
  }

  useEffect(() => {
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current)
    }
  }, [])

  const candidates = useMemo(() => {
    if (query === null) return []
    const q = query.toLowerCase()
    return members
      .filter((m) => m.id !== myMemberId && !m.isMe)
      .filter((m) => !q || m.nickname.toLowerCase().includes(q))
      .slice(0, 8)
  }, [members, myMemberId, query])

  const open = query !== null

  useEffect(() => {
    setActive(0)
  }, [query, candidates.length])

  useEffect(() => {
    return () => setComposerFocused(false)
  }, [setComposerFocused])

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: MouseEvent | TouchEvent) {
      const t = event.target as Node
      if (wrapRef.current?.contains(t)) return
      if (menuRef.current?.contains(t)) return
      setQuery(null)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
    }
  }, [open])

  function detectMention(value: string, caret: number) {
    const before = value.slice(0, caret)
    const match = before.match(MENTION_AT)
    if (!match) {
      setQuery(null)
      return
    }
    setQuery(match[2] ?? '')
  }

  function scheduleDetect(value: string, reportedCaret: number | null) {
    detectMention(value, caretForMentionDetect(inputRef.current, value, reportedCaret))
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (!el) return
      detectMention(el.value, caretForMentionDetect(el, el.value, el.selectionStart))
    })
  }

  function insertAtTrigger() {
    const el = inputRef.current
    if (!el || disabled) return
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? start
    const next = `${text.slice(0, start)}@${text.slice(end)}`
    setText(next)
    const caret = start + 1
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(caret, caret)
      detectMention(next, caret)
    })
  }

  function insertMention(member: MemberDTO) {
    const el = inputRef.current
    const caret = caretForMentionDetect(el, text, el?.selectionStart ?? null)
    const before = text.slice(0, caret)
    const after = text.slice(caret)
    const replaced = before.replace(/@([^\s@]*)$/, `@${member.nickname} `)
    const next = replaced + after
    setText(next)
    setMentionIds((ids) => (ids.includes(member.id) ? ids : [...ids, member.id]))
    setQuery(null)
    requestAnimationFrame(() => {
      el?.focus()
      const pos = replaced.length
      el?.setSelectionRange(pos, pos)
    })
  }

  function mentionIdsFromText(body: string) {
    const extra: string[] = []
    for (const m of members) {
      if (m.id === myMemberId || m.isMe) continue
      const nick = m.nickname.trim()
      if (!nick) continue
      const token = `@${nick}`
      const idx = body.toLowerCase().indexOf(token.toLowerCase())
      if (idx < 0) continue
      const before = idx === 0 || /\s/.test(body[idx - 1] ?? ' ')
      const afterCh = body[idx + token.length]
      const after = afterCh == null || /[\s.,!?;:]/.test(afterCh)
      if (before && after) extra.push(m.id)
    }
    return extra
  }

  function submit() {
    const body = text.trim()
    if (!body || disabled || sending) return
    const ids = [...new Set([...mentionIds, ...mentionIdsFromText(body)])]
    onSend({ text: body, mentionIds: ids })
    setText('')
    setMentionIds([])
    setQuery(null)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (open) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setQuery(null)
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (candidates.length === 0) return
        setActive((i) => (i + 1) % candidates.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        if (candidates.length === 0) return
        setActive((i) => (i - 1 + candidates.length) % candidates.length)
        return
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        if (candidates[active]) {
          event.preventDefault()
          insertMention(candidates[active])
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          setQuery(null)
          return
        }
      }
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      {open ? (
        <ul
          ref={menuRef}
          role="listbox"
          aria-label="Thành viên để nhắc"
          className="absolute inset-x-0 bottom-full z-50 mb-2 max-h-[min(40vh,280px)] overflow-y-auto rounded-xl bg-white py-1 shadow-[0_8px_24px_rgb(27_28_26/0.16)] ring-1 ring-outline-variant/80"
        >
          <li className="sticky top-0 bg-white px-3 py-1.5 text-[11px] font-semibold tracking-wide text-on-surface-variant uppercase">
            Nhắc thành viên
          </li>
          {candidates.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-on-surface-variant">
              {members.length === 0 ? 'Đang tải thành viên…' : `Không khớp “@${query}”.`}
            </li>
          ) : (
            candidates.map((m, index) => {
              const selected = index === active
              const mine = m.id === myMemberId || m.isMe
              return (
                <li key={m.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm ${
                      selected ? 'bg-surface-variant text-primary' : 'text-on-surface hover:bg-surface-low'
                    }`}
                    onMouseDown={(event) => {
                      event.preventDefault()
                      insertMention(m)
                    }}
                    onTouchEnd={(event) => {
                      event.preventDefault()
                      insertMention(m)
                    }}
                    onMouseEnter={() => setActive(index)}
                  >
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                        selected ? 'bg-primary text-on-primary' : 'bg-surface-variant text-primary'
                      }`}
                    >
                      {initials(m.nickname)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        @{m.nickname}
                        {mine ? ' (Bạn)' : ''}
                      </span>
                      {m.role === 'ADMIN' ? (
                        <span className="block text-[11px] text-on-surface-variant">Trưởng nhóm</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              )
            })
          )}
        </ul>
      ) : null}

      <div className="flex items-end gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label="Nhắc thành viên"
          onMouseDown={(event) => event.preventDefault()}
          onClick={insertAtTrigger}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-low text-base font-semibold text-primary ring-1 ring-outline-variant/70 disabled:opacity-50 min-[900px]:hidden"
        >
          @
        </button>
        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          disabled={disabled}
          placeholder=""
          aria-autocomplete="list"
          aria-expanded={open}
          className="max-h-28 min-h-11 flex-1 resize-none rounded-xl bg-surface-low px-3 py-2.5 text-base outline-none ring-1 ring-outline-variant/70 focus:ring-2 focus:ring-primary min-[900px]:text-sm"
          onFocus={() => setComposerFocused(true)}
          onBlur={() => {
            window.setTimeout(() => {
              if (document.activeElement === inputRef.current) return
              if (menuRef.current?.contains(document.activeElement)) return
              setComposerFocused(false)
            }, 120)
          }}
          onChange={(e) => {
            const value = e.target.value
            setText(value)
            bumpTyping(value)
            scheduleDetect(value, e.target.selectionStart)
          }}
          onInput={(e) => {
            const el = e.currentTarget
            bumpTyping(el.value)
            scheduleDetect(el.value, el.selectionStart)
          }}
          onCompositionEnd={(e) => {
            const el = e.currentTarget
            scheduleDetect(el.value, el.selectionStart)
          }}
          onKeyUp={(e) => {
            if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') return
            scheduleDetect(e.currentTarget.value, e.currentTarget.selectionStart)
          }}
          onClick={(e) => {
            scheduleDetect(e.currentTarget.value, e.currentTarget.selectionStart)
          }}
          onSelect={(e) => {
            scheduleDetect(e.currentTarget.value, e.currentTarget.selectionStart)
          }}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          disabled={disabled || sending || !text.trim()}
          onClick={submit}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50"
        >
          {sending ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3.5 animate-spin rounded-full border-2 border-on-primary/30 border-t-on-primary" />
              Đang gửi…
            </span>
          ) : (
            'Gửi'
          )}
        </button>
      </div>
    </div>
  )
}
