import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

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
  const setComposerFocused = useUiStore((s) => s.setComposerFocused)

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

  useEffect(() => {
    return () => setComposerFocused(false)
  }, [setComposerFocused])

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
      // Prefer above the composer; if clipped, sit just above wrap (above keyboard).
      let top = rect.top - 8 - menuH
      if (top < 8) top = Math.max(8, rect.top - menuH - 8)
      setMenuPos({ top, left, width })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place)
    window.visualViewport?.addEventListener('scroll', place)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('scroll', place)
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
                        onTouchEnd={(event) => {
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
          placeholder="Nhắn tin… gõ @ để nhắc thành viên"
          aria-autocomplete="list"
          aria-expanded={open}
          // text-base (16px) avoids iOS focus zoom; desktop can stay slightly tighter
          className="max-h-28 min-h-11 flex-1 resize-none rounded-xl bg-surface-low px-3 py-2.5 text-base outline-none ring-1 ring-outline-variant/70 focus:ring-2 focus:ring-primary min-[900px]:text-sm"
          onFocus={() => setComposerFocused(true)}
          onBlur={() => {
            // Delay so mention tap / @ button can run first
            window.setTimeout(() => {
              if (document.activeElement === inputRef.current) return
              if (menuRef.current?.contains(document.activeElement)) return
              setComposerFocused(false)
            }, 120)
          }}
          onChange={(e) => {
            const value = e.target.value
            setText(value)
            scheduleDetect(value, e.target.selectionStart)
          }}
          onInput={(e) => {
            const el = e.currentTarget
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
