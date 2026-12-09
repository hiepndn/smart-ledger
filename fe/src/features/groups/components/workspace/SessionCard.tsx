import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { ApiError } from '@/shared/api/client'
import { Spinner, SpinnerLabel } from '@/shared/ui/Spinner'
import { formatDong, formatDayMonth } from '@/shared/lib/money'
import {
  deleteSession,
  updateSession,
  type SessionSnapshotDTO,
  type SessionStatus,
  type SessionSummaryDTO,
} from '@/features/sessions/api/sessions'

const STATUS_OPTIONS: { value: SessionStatus; label: string }[] = [
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'SETTLING', label: 'Đang chốt' },
  { value: 'ARCHIVED', label: 'Đã lưu trữ' },
]

export function sessionStatusLabel(status: SessionStatus) {
  return STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status
}

export function sessionStatusClass(status: SessionStatus) {
  if (status === 'OPEN') return 'bg-surface-variant text-primary'
  if (status === 'SETTLING') return 'bg-warning-container text-on-warning-container'
  return 'bg-success-container text-on-success-container'
}

type Props = {
  groupId: string
  session: SessionSummaryDTO
  selected: boolean
  onSelect: () => void
  onUpdated: (snap: SessionSnapshotDTO) => void
  onDeleted: (sessionId: string) => void
}

export function SessionCard({ groupId, session, selected, onSelect, onUpdated, onDeleted }: Props) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(session.title)
  const [statusOpen, setStatusOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const statusMenuRef = useRef<HTMLUListElement>(null)
  const statusBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setTitle(session.title)
    setEditing(false)
    setStatusOpen(false)
    setConfirmDelete(false)
    setError(null)
  }, [session.id, session.title])

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  useLayoutEffect(() => {
    if (!statusOpen) {
      setMenuPos(null)
      return
    }
    function place() {
      const btn = statusBtnRef.current
      if (!btn) return
      const rect = btn.getBoundingClientRect()
      setMenuPos({ top: rect.bottom + 4, left: rect.left })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [statusOpen])

  useEffect(() => {
    if (!statusOpen) return
    function onPointerDown(event: MouseEvent | TouchEvent) {
      const t = event.target as Node
      if (statusBtnRef.current?.contains(t)) return
      if (statusMenuRef.current?.contains(t)) return
      setStatusOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setStatusOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [statusOpen])

  async function saveTitle() {
    const next = title.trim()
    if (!next || next === session.title) {
      setTitle(session.title)
      setEditing(false)
      return
    }
    setError(null)
    setBusy(true)
    try {
      const snap = await updateSession(groupId, session.id, { title: next })
      onUpdated(snap)
      setEditing(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được tên.')
    } finally {
      setBusy(false)
    }
  }

  async function onSetStatus(status: SessionStatus) {
    setStatusOpen(false)
    if (status === session.status) return
    setError(null)
    setBusy(true)
    try {
      const snap = await updateSession(groupId, session.id, { status })
      onUpdated(snap)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được trạng thái.')
    } finally {
      setBusy(false)
    }
  }

  async function onConfirmDelete() {
    setError(null)
    setBusy(true)
    try {
      await deleteSession(groupId, session.id)
      onDeleted(session.id)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xoá được buổi.')
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <div
      className={`relative rounded-2xl px-4 py-3 ring-1 transition-colors duration-100 ${
        selected ? 'bg-surface-lowest ring-primary' : 'bg-surface-low ring-outline-variant/60'
      }`}
    >
      <div className="flex items-start gap-2">
        <button type="button" onClick={onSelect} className="min-w-0 flex-1 text-left">
          {editing ? (
            <span className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <input
                ref={inputRef}
                value={title}
                disabled={busy}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void saveTitle()
                  }
                  if (e.key === 'Escape') {
                    setTitle(session.title)
                    setEditing(false)
                  }
                }}
                onBlur={() => void saveTitle()}
                className="min-w-0 flex-1 rounded-lg bg-white px-2 py-1.5 font-display text-base font-semibold text-on-surface outline-none ring-2 ring-primary min-[900px]:text-sm"
                aria-label="Tên buổi"
              />
              {busy ? <Spinner className="size-3.5 shrink-0 text-primary" /> : null}
              <span className="shrink-0 text-xs text-on-surface-variant">
                • {formatDayMonth(session.sessionDate)}
              </span>
            </span>
          ) : (
            <p className="font-display text-sm font-semibold text-on-surface">
              {session.title} • {formatDayMonth(session.sessionDate)}
              {selected ? ' (Đang chọn)' : ''}
            </p>
          )}
          <p className="mt-1 text-xs text-on-surface-variant">
            {session.expenseCount} khoản chi · Tổng {formatDong(session.totalAmount)}
            {session.previewTitle ? ` · ${session.previewTitle}` : ''}
          </p>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            disabled={busy}
            aria-label="Sửa tên buổi"
            title="Sửa tên"
            onClick={(e) => {
              e.stopPropagation()
              onSelect()
              setStatusOpen(false)
              setEditing(true)
            }}
            className="flex size-8 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-variant hover:text-primary"
          >
            <PencilIcon />
          </button>
          <button
            type="button"
            disabled={busy}
            aria-label="Xoá buổi"
            title="Xoá buổi"
            onClick={(e) => {
              e.stopPropagation()
              onSelect()
              setEditing(false)
              setStatusOpen(false)
              setConfirmDelete(true)
            }}
            className="flex size-8 items-center justify-center rounded-full text-error transition-colors hover:bg-error-container"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      {confirmDelete ? (
        <div
          className="mt-3 rounded-xl bg-error-container px-3 py-3 text-on-error-container"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="text-sm font-semibold">Xoá buổi “{session.title}”?</p>
          <p className="mt-1 text-xs opacity-90">
            Khoản chi và đối soát trong buổi sẽ bị ẩn. Không hoàn tác được.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDelete(false)}
              className="h-9 flex-1 rounded-lg bg-surface-lowest px-3 text-sm font-semibold text-on-surface ring-1 ring-outline-variant/70"
            >
              Huỷ
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirmDelete()}
              className="h-9 flex-1 rounded-lg bg-error px-3 text-sm font-semibold text-on-error"
            >
              <SpinnerLabel loading={busy} label="Xoá buổi" loadingLabel="Đang xoá…" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-2 inline-flex">
        <button
          ref={statusBtnRef}
          type="button"
          disabled={busy}
          aria-expanded={statusOpen}
          aria-haspopup="listbox"
          onClick={(e) => {
            e.stopPropagation()
            onSelect()
            setEditing(false)
            setConfirmDelete(false)
            setStatusOpen((v) => !v)
          }}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${sessionStatusClass(session.status)}`}
        >
          {busy && !editing && !confirmDelete ? <Spinner className="size-3" /> : null}
          {sessionStatusLabel(session.status)}
          <ChevronIcon open={statusOpen} />
        </button>

        {statusOpen && menuPos
          ? createPortal(
              <ul
                ref={statusMenuRef}
                role="listbox"
                style={{ top: menuPos.top, left: menuPos.left }}
                className="fixed z-50 min-w-[9.5rem] overflow-hidden rounded-lg bg-white py-1 shadow-[0_8px_24px_rgb(27_28_26/0.14)] ring-1 ring-outline-variant/80"
              >
                {STATUS_OPTIONS.map((opt) => {
                  const active = session.status === opt.value
                  return (
                    <li key={opt.value} role="option" aria-selected={active}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation()
                          void onSetStatus(opt.value)
                        }}
                        className={`flex w-full items-center justify-between gap-3 px-2.5 py-1.5 text-left text-[11px] font-medium ${
                          active
                            ? 'bg-surface-variant text-primary'
                            : 'text-on-surface hover:bg-surface-low'
                        }`}
                      >
                        {opt.label}
                        {active ? <span aria-hidden>✓</span> : null}
                      </button>
                    </li>
                  )
                })}
              </ul>,
              document.body,
            )
          : null}
      </div>

      {error ? (
        <p className="mt-2 rounded-lg bg-warning-container px-2 py-1.5 text-[11px] text-on-warning-container">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function PencilIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M15.232 5.232a2.5 2.5 0 0 1 3.536 3.536L8.5 19H5v-3.5L15.232 5.232Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 7 17 10.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4.5 7h15"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9.5 7V5.8A1.8 1.8 0 0 1 11.3 4h1.4A1.8 1.8 0 0 1 14.5 5.8V7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M18.2 7v11.2A1.8 1.8 0 0 1 16.4 20H7.6a1.8 1.8 0 0 1-1.8-1.8V7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M10 11v5M14 11v5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={`transition-transform duration-100 ${open ? 'rotate-180' : ''}`}
    >
      <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
