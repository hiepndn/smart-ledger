import { useMemo, useState } from 'react'

import { ApiError } from '@/shared/api/client'
import type { MemberDTO } from '@/features/members/api/members'
import {
  applyCarryOver,
  type CarryOverCandidateDTO,
  type SessionSnapshotDTO,
} from '@/features/sessions/api/sessions'
import { formatDong } from '@/shared/lib/money'
import { Button } from '@/shared/ui/Button'

import { memberName } from './workspace-context'

export function CarryOverSheet({
  groupId,
  sessionId,
  members,
  candidates,
  onClose,
  onApplied,
}: {
  groupId: string
  sessionId: string
  members: MemberDTO[]
  candidates: CarryOverCandidateDTO[]
  onClose: () => void
  onApplied: (snap: SessionSnapshotDTO) => void
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(candidates.map((c) => c.id)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const totalSelected = useMemo(
    () => candidates.filter((c) => selected.has(c.id)).reduce((sum, c) => sum + c.amount, 0),
    [candidates, selected],
  )

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function onSubmit() {
    setError(null)
    setBusy(true)
    try {
      const snap = await applyCarryOver(groupId, sessionId, [...selected])
      onApplied(snap)
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không gộp nợ được.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-auto rounded-t-3xl bg-surface-lowest p-5 shadow-card sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-on-surface">Gộp nợ sót</h2>
            <p className="mt-0.5 text-sm text-on-surface-variant">
              Chọn lệnh gộp sang buổi này. Lệnh bỏ chọn sẽ đánh dấu đã xong.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-surface-high px-3 py-1 text-xs font-semibold text-on-surface"
          >
            Đóng
          </button>
        </div>

        <ul className="mt-4 space-y-2">
          {candidates.map((c) => {
            const on = selected.has(c.id)
            return (
              <li key={c.id}>
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 ring-1 ${
                    on
                      ? 'bg-primary/8 ring-primary/30'
                      : 'bg-surface-low ring-outline-variant/60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(c.id)}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-on-surface">
                      {memberName(members, c.fromMemberId)} → bạn · {formatDong(c.amount)}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                      {c.sessionTitle}
                    </span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>

        <p className="mt-3 text-xs text-on-surface-variant">
          Gộp {selected.size}/{candidates.length} lệnh · {formatDong(totalSelected)}
          {candidates.length - selected.size > 0
            ? ` · ${candidates.length - selected.size} lệnh bỏ qua (đánh dấu xong)`
            : null}
        </p>

        {error ? (
          <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
            {error}
          </p>
        ) : null}

        <Button type="button" size="lg" className="mt-4 w-full" disabled={busy} onClick={() => void onSubmit()}>
          {busy ? 'Đang gộp…' : 'Xác nhận gộp nợ'}
        </Button>
      </div>
    </div>
  )
}
