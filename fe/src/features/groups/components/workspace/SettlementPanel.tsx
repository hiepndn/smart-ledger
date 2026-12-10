import { useEffect, useState } from 'react'

import { ApiError } from '@/shared/api/client'
import type { MemberDTO } from '@/features/members/api/members'
import {
  confirmTransfer,
  listCarryOverCandidates,
  setSessionMode,
  type CarryOverCandidateDTO,
  type OptimizationMode,
  type SessionSnapshotDTO,
} from '@/features/sessions/api/sessions'
import { TransferPaySheet, type TransferPayTarget } from '@/features/settlements'
import { formatDong, formatSignedDong, sessionHeading } from '@/shared/lib/money'
import { Spinner, SpinnerLabel } from '@/shared/ui/Spinner'

import { CarryOverSheet } from './CarryOverSheet'
import { memberName } from './workspace-context'

const MODE_OPTIONS: { value: OptimizationMode; label: string; hint: string }[] = [
  { value: 'ONE_HUB', label: 'Gom 1 đầu mối', hint: 'Mọi người chuyển qua người nhận nhiều nhất' },
  { value: 'MIN_TX', label: 'Ít lệnh nhất', hint: 'Tối thiểu số lệnh chuyển khoản' },
  { value: 'MAX_ONE_PER_PERSON', label: 'Mỗi người 1 lệnh', hint: 'Mỗi người chỉ chuyển tối đa 1 lần' },
]

export function SettlementPanel({
  groupId,
  members,
  snap,
  onUpdated,
}: {
  groupId: string
  members: MemberDTO[]
  snap: SessionSnapshotDTO
  onUpdated: (snap: SessionSnapshotDTO) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modeBusy, setModeBusy] = useState(false)
  const [pendingMode, setPendingMode] = useState<OptimizationMode | null>(null)
  const [payTarget, setPayTarget] = useState<TransferPayTarget | null>(null)
  const [carryCandidates, setCarryCandidates] = useState<CarryOverCandidateDTO[]>([])
  const [carryOpen, setCarryOpen] = useState(false)
  const me = snap.me
  const pending = snap.transfers.filter((t) => t.status === 'PENDING').length
  const netPositive = (me?.net ?? 0) >= 0
  const currentMode = snap.optimizationMode ?? 'MAX_ONE_PER_PERSON'
  const modeHint = MODE_OPTIONS.find((m) => m.value === currentMode)?.hint
  const archived = snap.status === 'ARCHIVED'
  const canCarry = snap.status === 'OPEN'

  useEffect(() => {
    if (!canCarry) {
      setCarryCandidates([])
      return
    }
    let cancelled = false
    void listCarryOverCandidates(groupId, snap.id)
      .then((res) => {
        if (!cancelled) setCarryCandidates(res.candidates)
      })
      .catch(() => {
        if (!cancelled) setCarryCandidates([])
      })
    return () => {
      cancelled = true
    }
  }, [canCarry, groupId, snap.id, snap.confirmedCount, snap.expenseCount])

  async function onConfirm(id: string) {
    setError(null)
    setBusyId(id)
    try {
      const next = await confirmTransfer(groupId, snap.id, id)
      onUpdated(next)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xác nhận được.')
    } finally {
      setBusyId(null)
    }
  }

  async function onModeChange(mode: OptimizationMode) {
    if (mode === currentMode || archived || modeBusy) return
    setError(null)
    setPendingMode(mode)
    setModeBusy(true)
    try {
      const next = await setSessionMode(groupId, snap.id, mode)
      onUpdated(next)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi chế độ được.')
    } finally {
      setModeBusy(false)
      setPendingMode(null)
    }
  }

  function openPaySheet(t: {
    id: string
    fromMemberId: string
    toMemberId: string
    amount: number
    proofFileId?: string | null
    status?: 'PENDING' | 'CONFIRMED' | 'ROLLED_OVER'
  }) {
    setError(null)
    setPayTarget({
      settlementId: t.id,
      fromMemberId: t.fromMemberId,
      toMemberId: t.toMemberId,
      amount: t.amount,
      sessionTitle: snap.title,
      proofFileId: t.proofFileId ?? null,
      status: t.status,
    })
  }

  return (
    <div className="space-y-4">
      {carryCandidates.length > 0 ? (
        <button
          type="button"
          onClick={() => setCarryOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-2xl bg-warning-container px-4 py-3 text-left ring-1 ring-warning/25"
        >
          <span>
            <span className="block text-sm font-semibold text-on-warning-container">
              Có {carryCandidates.length} nợ sót buổi trước
            </span>
            <span className="mt-0.5 block text-[11px] text-on-warning-container/80">
              Chạm để chọn lệnh gộp sang buổi này
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-surface-lowest px-2.5 py-1 text-[11px] font-semibold text-secondary">
            Gộp nợ
          </span>
        </button>
      ) : null}

      <section className="rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 min-[900px]:p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-on-surface">
            Bảng tính toán của bạn
            <span className="mt-0.5 hidden text-sm font-normal text-on-surface-variant min-[900px]:block">
              {sessionHeading(snap.title, snap.sessionDate)}
            </span>
          </h2>
          {me && me.net !== 0 ? (
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                netPositive
                  ? 'bg-success-container text-on-success-container'
                  : 'bg-warning-container text-on-warning-container'
              }`}
            >
              {netPositive ? `Nhận lại ${formatSignedDong(me.net)}` : `Cần trả ${formatDong(-me.net)}`}
            </span>
          ) : null}
        </div>

        <dl className="mt-4 space-y-2 text-sm">
          <Row label="Tiền cần trả" value={formatDong(me?.owed ?? 0)} />
          <Row label="Tiền bạn ứng trước" value={formatDong(me?.prepaid ?? 0)} />
          <Row label="Tiền đã trả" value={formatDong(me?.paid ?? 0)} />
          <div className="flex items-center justify-between border-t border-outline-variant/50 pt-2">
            <dt className="font-medium text-on-surface">Kết quả ròng ({netPositive ? 'Nhận lại' : 'Cần trả'})</dt>
            <dd
              className={`font-mono font-semibold ${
                netPositive ? 'text-success' : 'text-secondary'
              }`}
            >
              {formatSignedDong(me?.net ?? 0)}
            </dd>
          </div>
        </dl>

        {me && me.lines.length > 0 ? (
          <div className="mt-3 rounded-xl bg-success-container/60 px-3 py-2.5 text-xs text-on-success-container">
            <p className="font-semibold">Chi tiết cách tính {formatDong(me.owed)}</p>
            <ul className="mt-1 space-y-0.5">
              {me.lines.map((line) => (
                <li key={line.expenseId}>
                  · {line.title}: {formatDong(line.owed)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 min-[900px]:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-on-surface">Kết quả thu chi tối ưu</h2>
          {snap.transfers.length > 0 ? (
            <span className="rounded-full bg-surface-variant px-2.5 py-0.5 text-[11px] font-medium text-primary">
              {snap.transfers.length} lệnh
            </span>
          ) : null}
        </div>

        <div
          className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-surface-low p-1 ring-1 ring-outline-variant/60"
          role="group"
          aria-label="Chế độ tối ưu"
        >
          {MODE_OPTIONS.map((opt) => {
            const active = opt.value === currentMode
            return (
              <button
                key={opt.value}
                type="button"
                disabled={archived || modeBusy}
                onClick={() => void onModeChange(opt.value)}
                className={`rounded-lg px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition ${
                  active
                    ? 'bg-surface-lowest text-primary shadow-sm ring-1 ring-outline-variant/80'
                    : 'text-on-surface-variant hover:text-on-surface'
                } disabled:opacity-50`}
              >
                {modeBusy && pendingMode === opt.value ? (
                  <SpinnerLabel loading label={opt.label} loadingLabel="Đang đổi…" />
                ) : (
                  opt.label
                )}
              </button>
            )
          })}
        </div>
        {modeHint ? <p className="mt-2 text-[11px] text-on-surface-variant">{modeHint}</p> : null}

        {snap.transfers.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">Chưa có lệnh chuyển. Thêm khoản chia để tính.</p>
        ) : (
          <ul className="mt-3 divide-y divide-outline-variant/50">
            {snap.transfers.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0 truncate text-on-surface">
                  {memberName(members, t.fromMemberId)} → {memberName(members, t.toMemberId)}
                </span>
                <span className="font-mono font-semibold text-on-surface">{formatDong(t.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 min-[900px]:p-5">
        <h2 className="font-display text-base font-semibold text-on-surface">Xác nhận chuyển khoản & Check hóa đơn</h2>
        <p className="mt-1 text-xs text-on-surface-variant">
          {snap.confirmedCount}/{snap.transfers.length || 0} đã hoàn tất · Chạm để chốt nhanh
        </p>
        {snap.transfers.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">Chưa có lệnh cần xác nhận.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {snap.transfers.map((t) => {
              const done = t.status === 'CONFIRMED'
              const rolled = t.status === 'ROLLED_OVER'
              const canConfirm = me?.memberId === t.toMemberId && t.status === 'PENDING'
              return (
                <li
                  key={t.id}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ${
                    done || rolled
                      ? 'bg-success-container/70 ring-success/20'
                      : 'bg-surface-low ring-outline-variant/60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={done || rolled}
                    disabled={!canConfirm || busyId === t.id}
                    onChange={() => {
                      if (canConfirm) void onConfirm(t.id)
                    }}
                    className="size-4 accent-success"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-on-surface">
                      {memberName(members, t.fromMemberId)} → {memberName(members, t.toMemberId)} ·{' '}
                      {formatDong(t.amount)}
                      {t.proofFileId ? (
                        <span className="ml-1 text-[10px] font-semibold text-primary">· Bill</span>
                      ) : null}
                    </p>
                    {!rolled ? (
                      <button
                        type="button"
                        onClick={() => openPaySheet(t)}
                        className="text-[11px] font-medium text-primary"
                      >
                        {done
                          ? 'Xem lại QR / tin CK'
                          : `Mở QR ${memberName(members, t.toMemberId).split(' ')[0]}`}
                      </button>
                    ) : (
                      <span className="text-[11px] text-on-surface-variant">Đã gộp sang buổi khác</span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      rolled
                        ? 'bg-surface-variant text-primary'
                        : done
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {busyId === t.id ? (
                      <span className="inline-flex items-center gap-1">
                        <Spinner className="size-3" />
                        Đang xác nhận…
                      </span>
                    ) : rolled ? (
                      'Đã gộp'
                    ) : done ? (
                      'Đã chuyển'
                    ) : (
                      'Chờ chuyển'
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {pending > 0 ? (
          <p className="mt-2 text-xs text-on-surface-variant">Còn {pending} lệnh chờ người nhận xác nhận.</p>
        ) : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
            {error}
          </p>
        ) : null}
      </section>

      {payTarget ? (
        <TransferPaySheet
          groupId={groupId}
          sessionId={snap.id}
          members={members}
          transfer={payTarget}
          onClose={() => setPayTarget(null)}
          onUpdated={onUpdated}
        />
      ) : null}

      {carryOpen ? (
        <CarryOverSheet
          groupId={groupId}
          sessionId={snap.id}
          members={members}
          candidates={carryCandidates}
          onClose={() => setCarryOpen(false)}
          onApplied={(next) => {
            onUpdated(next)
            setCarryCandidates([])
          }}
        />
      ) : null}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="font-mono font-medium text-on-surface">{value}</dd>
    </div>
  )
}
