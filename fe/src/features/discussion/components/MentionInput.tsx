import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

import type { MemberDTO } from '@/features/members/api/members'
import { initials } from '@/shared/lib/initials'

export type MentionDraft = {
  text: string
  mentionIds: string[]
}

const MENTION_AT = /(^|[\s\u00A0])@([^\s@]*)$/

export function MentionInput({
  members,
  myMemberId,
  disabled,
  onSend,
}: {
  members: MemberDTO[]
  myMemberId: string | null
  disabled?: boolean
  onSend: (draft: MentionDraft) => void
}) {
  const [text, setText] = useState('')
  const [mentionIds, setMentionIds] = useState<string[]>([])
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)

  const candidates = useMemo(() => {
    if (query === null) return []
    const q = query.toLowerCase()
    return members
      .filter((m) => !q || m.nickname.toLowerCase().includes(q))
      .slice(0, 8)
  }, [members, query])

  const open = query !== null

  useEffect(() => {
    setActive(0)
  }, [query, candidates.length])

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null)
      return
    }
    function place() {
      const wrap = wrapRef.current
      if (!wrap) return
      const rect = wrap.getBoundingClientRect()
      const itemH = 44
      const headerH = 28
      const emptyH = 44
      const listH = candidates.length > 0 ? candidates.length * itemH : emptyH
      const menuH = Math.min(headerH + listH + 8, 280)
      const width = Math.min(rect.width, window.innerWidth - 16)
      let left = rect.left
      if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8)
      let top = rect.top - 8 - menuH
      if (top < 8) top = 8
      setMenuPos({ top, left, width })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, candidates.length, text])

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

  function insertMention(member: MemberDTO) {
    const el = inputRef.current
    const caret = el?.selectionStart ?? text.length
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

  function submit() {
    const body = text.trim()
    if (!body || disabled) return
    onSend({ text: body, mentionIds })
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
      {open && menuPos
        ? createPortal(
            <ul
              ref={menuRef}
              role="listbox"
              aria-label="Thành viên để nhắc"
              style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }}
              className="fixed z-50 overflow-hidden rounded-xl bg-white py-1 shadow-[0_8px_24px_rgb(27_28_26/0.16)] ring-1 ring-outline-variant/80"
            >
              <li className="px-3 py-1.5 text-[11px] font-semibold tracking-wide text-on-surface-variant uppercase">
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
                        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm ${
                          selected ? 'bg-surface-variant text-primary' : 'text-on-surface hover:bg-surface-low'
                        }`}
                        onMouseDown={(event) => {
                          event.preventDefault()
                          insertMention(m)
                        }}
                        onMouseEnter={() => setActive(index)}
                      >
                        <span
                          className={`flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                            selected
                              ? 'bg-primary text-on-primary'
                              : 'bg-surface-variant text-primary'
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
            </ul>,
            document.body,
          )
        : null}

      <div className="flex items-end gap-2">
        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          disabled={disabled}
          placeholder="Nhắn tin… gõ @ để nhắc thành viên"
          aria-autocomplete="list"
          aria-expanded={open}
          className="max-h-28 min-h-11 flex-1 resize-none rounded-xl bg-surface-low px-3 py-2.5 text-sm outline-none ring-1 ring-outline-variant/70 focus:ring-2 focus:ring-primary"
          onChange={(e) => {
            const value = e.target.value
            setText(value)
            detectMention(value, e.target.selectionStart ?? value.length)
          }}
          onKeyUp={(e) => {
            if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') return
            detectMention(e.currentTarget.value, e.currentTarget.selectionStart ?? e.currentTarget.value.length)
          }}
          onClick={(e) => {
            detectMention(e.currentTarget.value, e.currentTarget.selectionStart ?? e.currentTarget.value.length)
          }}
          onKeyDown={onKeyDown}
        />
        <button
          type="button"
          disabled={disabled || !text.trim()}
          onClick={submit}
          className="h-11 shrink-0 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50"
        >
          Gửi
        </button>
      </div>
    </div>
  )
}
