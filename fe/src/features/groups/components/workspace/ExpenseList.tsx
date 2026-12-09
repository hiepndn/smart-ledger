import { useState } from 'react'

import { ApiError } from '@/shared/api/client'
import type { MemberDTO } from '@/features/members/api/members'
import {
  deleteExpense,
  updateExpense,
  type ExpenseDTO,
  type SessionSnapshotDTO,
} from '@/features/sessions/api/sessions'
import { formatDong } from '@/shared/lib/money'
import { SpinnerLabel } from '@/shared/ui/Spinner'

export function ExpenseList({
  groupId,
  sessionId,
  expenses,
  members,
  locked,
  onUpdated,
  onEdit,
}: {
  groupId: string
  sessionId: string
  expenses: ExpenseDTO[]
  members: MemberDTO[]
  locked?: boolean
  onUpdated: (snap: SessionSnapshotDTO) => void
  onEdit: (expense: ExpenseDTO) => void
}) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const nameOf = (memberId: string) => members.find((m) => m.id === memberId)?.nickname ?? '—'

  async function onResplitAll(expense: ExpenseDTO) {
    setError(null)
    setBusyId(expense.id)
    try {
      const snap = await updateExpense(groupId, sessionId, expense.id, {
        title: expense.title,
        amount: expense.amount,
        paidByMemberId: expense.paidByMemberId,
        splitType: 'EQUAL',
        participantMemberIds: members.map((m) => m.id),
        receiptFileId: expense.receiptFileId,
      })
      onUpdated(snap)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không chia lại được khoản.')
    } finally {
      setBusyId(null)
    }
  }

  async function onConfirmDelete(expense: ExpenseDTO) {
    setError(null)
    setBusyId(expense.id)
    try {
      const snap = await deleteExpense(groupId, sessionId, expense.id)
      onUpdated(snap)
      setConfirmId(null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xoá được khoản.')
    } finally {
      setBusyId(null)
    }
  }

  if (expenses.length === 0) {
    return (
      <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
        <h2 className="font-display text-base font-semibold text-on-surface">Khoản đã nhập</h2>
        <p className="mt-2 text-sm text-on-surface-variant">Chưa có khoản nào trong buổi này.</p>
      </section>
    )
  }

  return (
    <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <h2 className="font-display text-base font-semibold text-on-surface">
        Khoản đã nhập ({expenses.length})
      </h2>

      {error ? (
        <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
          {error}
        </p>
      ) : null}

      <ul className="mt-3 divide-y divide-outline-variant/50">
        {expenses.map((e, i) => {
          const confirming = confirmId === e.id
          const busy = busyId === e.id
          const carryOver = e.splitType === 'CARRY_OVER'
          const splitIds = new Set(e.splits.map((s) => s.memberId))
          const splitCount = e.splits.length
          const missing = members.filter((m) => !splitIds.has(m.id)).length
          const canResplitAll =
            !locked && !carryOver && e.splitType === 'EQUAL' && missing > 0
          const shareUnits =
            e.splitType === 'SHARES'
              ? e.splits.reduce((sum, sp) => sum + (sp.shareValue ?? 1), 0)
              : 0
          const splitLabel =
            e.splitType === 'EQUAL'
              ? `Chia đều ${splitCount}/${members.length} người`
              : e.splitType === 'SHARES'
                ? `Theo suất · ${shareUnits} suất · ${splitCount} người`
                : e.splitType === 'PERCENT'
                  ? `Theo % · ${splitCount} người`
                  : e.splitType === 'EXACT'
                    ? `Theo giá · ${splitCount} người`
                    : 'Gộp nợ sót'
          return (
            <li key={e.id} className="py-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-on-surface">
                    #{i + 1} · {e.title}
                    {e.receiptFileId ? (
                      <span className="ml-1.5 rounded-full bg-surface-variant px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        HĐ
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {formatDong(e.amount)} · {nameOf(e.paidByMemberId)} ứng · {splitLabel}
                  </p>
                  {canResplitAll ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onResplitAll(e)}
                      className="mt-1.5 text-[11px] font-semibold text-primary"
                    >
                      <SpinnerLabel
                        loading={busy && !confirming}
                        label={`Thêm ${missing} người mới · chia đều lại`}
                        loadingLabel="Đang chia lại…"
                      />
                    </button>
                  ) : missing > 0 && !carryOver && !locked ? (
                    <p className="mt-1 text-[11px] text-on-surface-variant">
                      Thiếu người vào sau — bấm sửa để thêm vào phần chia.
                    </p>
                  ) : null}
                </div>
                {!locked && !carryOver ? (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label="Sửa khoản"
                      title="Sửa"
                      onClick={() => {
                        setConfirmId(null)
                        onEdit(e)
                      }}
                      className="flex size-8 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-variant hover:text-primary"
                    >
                      <PencilIcon />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label="Xoá khoản"
                      title="Xoá"
                      onClick={() => setConfirmId(e.id)}
                      className="flex size-8 items-center justify-center rounded-full text-error transition-colors hover:bg-error-container"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                ) : null}
              </div>

              {confirming ? (
                <div className="mt-2 rounded-xl bg-error-container px-3 py-3 text-on-error-container">
                  <p className="text-sm font-semibold">Xoá “{e.title}”?</p>
                  <p className="mt-1 text-xs opacity-90">Đối soát sẽ được tính lại.</p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmId(null)}
                      className="h-9 flex-1 rounded-lg bg-surface-lowest px-3 text-sm font-semibold text-on-surface ring-1 ring-outline-variant/70"
                    >
                      Huỷ
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onConfirmDelete(e)}
                      className="h-9 flex-1 rounded-lg bg-error px-3 text-sm font-semibold text-on-error"
                    >
                      <SpinnerLabel loading={busy} label="Xoá khoản" loadingLabel="Đang xoá…" />
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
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
      <path d="M13.5 7 17 10.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4.5 7h15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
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
      <path d="M10 11v5M14 11v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
