import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'

import { ApiError } from '@/shared/api/client'
import type { MemberDTO } from '@/features/members/api/members'
import {
  addExpense,
  updateExpense,
  type ExpenseDTO,
  type SessionSnapshotDTO,
  type SplitType,
} from '@/features/sessions/api/sessions'
import { compressImage, deleteGroupFile, uploadGroupFile } from '@/features/storage'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/SelectField'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { roundingExpenseTip } from '@/features/groups/model/rounding'
import { formatDong, formatDongInput, parseVndInput } from '@/shared/lib/money'

const splitOptions: { id: Exclude<SplitType, 'CARRY_OVER'>; label: string }[] = [
  { id: 'EQUAL', label: 'Chia đều' },
  { id: 'SHARES', label: 'Theo suất' },
  { id: 'PERCENT', label: 'Theo %' },
  { id: 'EXACT', label: 'Theo giá' },
]

const MAX_SHARES = 20

function defaultShareWeights(ids: string[], prev: Record<string, number> = {}) {
  const next: Record<string, number> = {}
  for (const id of ids) {
    const w = prev[id] ?? 1
    next[id] = Math.min(MAX_SHARES, Math.max(1, w))
  }
  return next
}

export function ExpenseForm({
  groupId,
  sessionId,
  members,
  nextIndex,
  roundingUnit = 1,
  locked,
  lockReason,
  editing,
  onCancelEdit,
  onSaved,
}: {
  groupId: string
  sessionId: string
  members: MemberDTO[]
  nextIndex: number
  roundingUnit?: number
  locked?: boolean
  lockReason?: string | null
  editing?: ExpenseDTO | null
  onCancelEdit?: () => void
  onSaved: (snap: SessionSnapshotDTO) => void
}) {
  const roundingTip = roundingExpenseTip(roundingUnit)
  const me = members.find((m) => m.isMe)
  const [amountText, setAmountText] = useState('')
  const [title, setTitle] = useState('')
  const [paidBy, setPaidBy] = useState(me?.id ?? members[0]?.id ?? '')
  const [splitType, setSplitType] = useState<SplitType>('EQUAL')
  const [selected, setSelected] = useState<Set<string>>(() => new Set(members.map((m) => m.id)))
  const [percents, setPercents] = useState<Record<string, string>>({})
  const [exacts, setExacts] = useState<Record<string, string>>({})
  const [shareWeights, setShareWeights] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [receiptFileId, setReceiptFileId] = useState<string | null>(null)
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null)
  const [receiptBusy, setReceiptBusy] = useState(false)
  const [splitOpen, setSplitOpen] = useState(Boolean(editing))
  const receiptUploadLock = useRef(false)

  useEffect(() => {
    if (members.length === 0) return
    if (editing) return
    setSelected((prev) => {
      if (prev.size === 0) return new Set(members.map((m) => m.id))
      const newcomers = members.filter((m) => !prev.has(m.id))
      if (newcomers.length === 0) return prev
      const hadEveryone = prev.size >= members.length - newcomers.length
      if (!hadEveryone) return prev
      const next = new Set(prev)
      for (const m of newcomers) next.add(m.id)
      return next
    })
    setPaidBy((prev) => prev || me?.id || members[0].id)
  }, [members, me, editing])

  useEffect(() => {
    if (!editing) return
    setSplitOpen(true)
    setTitle(editing.title)
    setAmountText(formatDongInput(String(editing.amount)))
    setPaidBy(editing.paidByMemberId)
    setSplitType(editing.splitType === 'CARRY_OVER' ? 'EQUAL' : editing.splitType)
    const ids = editing.splits.map((s) => s.memberId)
    setSelected(new Set(ids.length ? ids : members.map((m) => m.id)))
    const nextPercents: Record<string, string> = {}
    const nextExacts: Record<string, string> = {}
    const nextShares: Record<string, number> = {}
    for (const sp of editing.splits) {
      if (editing.splitType === 'PERCENT' && sp.shareValue != null) {
        nextPercents[sp.memberId] = String(Math.round(sp.shareValue / 100))
      }
      if (editing.splitType === 'EXACT') {
        nextExacts[sp.memberId] = formatDongInput(String(sp.owedAmount))
      }
      if (editing.splitType === 'SHARES' && sp.shareValue != null) {
        nextShares[sp.memberId] = Math.min(MAX_SHARES, Math.max(1, sp.shareValue))
      }
    }
    setPercents(nextPercents)
    setExacts(nextExacts)
    setShareWeights(
      editing.splitType === 'SHARES'
        ? defaultShareWeights(ids.length ? ids : members.map((m) => m.id), nextShares)
        : {},
    )
    setReceiptFileId(editing.receiptFileId)
    setReceiptPreview(null)
    setError(null)
  }, [editing, members])

  const amount = parseVndInput(amountText) ?? 0
  const selectedIds = members.filter((m) => selected.has(m.id)).map((m) => m.id)
  const originalSplitIds = useMemo(
    () => new Set(editing?.splits.map((s) => s.memberId) ?? []),
    [editing],
  )
  const lateJoiners = editing ? members.filter((m) => !originalSplitIds.has(m.id)) : []
  const totalShareUnits = useMemo(
    () => selectedIds.reduce((sum, id) => sum + (shareWeights[id] ?? 1), 0),
    [selectedIds, shareWeights],
  )

  const splitSummary =
    splitType === 'EQUAL'
      ? `Chia đều ${selected.size}/${members.length} người`
      : splitType === 'SHARES'
        ? `Theo suất · ${totalShareUnits} suất · ${selected.size} người`
        : splitType === 'PERCENT'
          ? `Theo % · ${selected.size} người`
          : `Theo giá · ${selected.size} người`

  const equalShares = useMemo(() => {
    const n = selectedIds.length
    const out: Record<string, number> = {}
    if (n === 0 || amount <= 0) {
      for (const m of members) out[m.id] = 0
      return out
    }
    const base = Math.floor(amount / n)
    const rem = amount % n
    selectedIds.forEach((id, i) => {
      out[id] = base + (i < rem ? 1 : 0)
    })
    for (const m of members) {
      if (out[m.id] === undefined) out[m.id] = 0
    }
    return out
  }, [amount, members, selectedIds])

  const weightedShares = useMemo(() => {
    const out: Record<string, number> = {}
    for (const m of members) out[m.id] = 0
    if (selectedIds.length === 0 || amount <= 0 || totalShareUnits <= 0) return out
    const rems: { id: string; frac: number; idx: number }[] = []
    let allocated = 0
    selectedIds.forEach((id, idx) => {
      const w = shareWeights[id] ?? 1
      const prod = amount * w
      const base = Math.floor(prod / totalShareUnits)
      out[id] = base
      allocated += base
      rems.push({ id, frac: prod % totalShareUnits, idx })
    })
    rems.sort((a, b) => (b.frac === a.frac ? a.idx - b.idx : b.frac - a.frac))
    let leftover = amount - allocated
    for (let i = 0; i < leftover && i < rems.length; i++) {
      out[rems[i].id] += 1
    }
    return out
  }, [amount, members, selectedIds, shareWeights, totalShareUnits])

  function resetCreateForm() {
    setAmountText('')
    setTitle('')
    setSplitType('EQUAL')
    setSelected(new Set(members.map((m) => m.id)))
    setPercents({})
    setExacts({})
    setShareWeights({})
    setPaidBy(me?.id ?? members[0]?.id ?? '')
    setReceiptFileId(null)
    setReceiptPreview(null)
    setError(null)
    setSplitOpen(false)
  }

  function onPickSplitType(next: Exclude<SplitType, 'CARRY_OVER'>) {
    setSplitType(next)
    if (next === 'SHARES') {
      setShareWeights((prev) => defaultShareWeights(selectedIds, prev))
    }
  }

  function bumpShare(id: string, delta: number) {
    setShareWeights((prev) => {
      const cur = prev[id] ?? 1
      const next = Math.min(MAX_SHARES, Math.max(1, cur + delta))
      return { ...prev, [id]: next }
    })
  }

  async function onPickReceipt(file: File | null) {
    if (!file || locked || receiptUploadLock.current) return
    receiptUploadLock.current = true
    setError(null)
    setReceiptBusy(true)
    const previousId = receiptFileId
    try {
      const compressed = await compressImage(file)
      const uploaded = await uploadGroupFile(groupId, compressed, {
        category: 'RECEIPT',
        sessionId,
      })
      setReceiptFileId(uploaded.id)
      setReceiptPreview(uploaded.url ?? URL.createObjectURL(compressed))
      if (previousId && previousId !== uploaded.id) {
        try {
          await deleteGroupFile(groupId, previousId)
        } catch {
          // orphan cleanup best-effort
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không upload được hóa đơn.')
    } finally {
      receiptUploadLock.current = false
      setReceiptBusy(false)
    }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else {
        next.add(id)
        if (splitType === 'SHARES') {
          setShareWeights((w) => ({ ...w, [id]: w[id] ?? 1 }))
        }
      }
      return next
    })
  }

  function selectAll() {
    if (selected.size === members.length) setSelected(new Set())
    else {
      const all = members.map((m) => m.id)
      setSelected(new Set(all))
      if (splitType === 'SHARES') {
        setShareWeights((prev) => defaultShareWeights(all, prev))
      }
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (!title.trim()) {
      setError('Nhập tên khoản')
      return
    }
    if (amount <= 0) {
      setError('Nhập số tiền')
      return
    }
    if (selectedIds.length === 0) {
      setError('Chọn ít nhất một người chia')
      return
    }
    const bodyPercents: Record<string, number> = {}
    const bodyExact: Record<string, number> = {}
    const bodyShares: Record<string, number> = {}
    if (splitType === 'PERCENT') {
      let sum = 0
      for (const id of selectedIds) {
        const p = Number(percents[id] || 0)
        bodyPercents[id] = p
        sum += p
      }
      if (sum !== 100) {
        setError('Tổng phần trăm phải bằng 100%')
        return
      }
    }
    if (splitType === 'EXACT') {
      let sum = 0
      for (const id of selectedIds) {
        const v = parseVndInput(exacts[id] || '') ?? 0
        bodyExact[id] = v
        sum += v
      }
      if (sum !== amount) {
        setError('Tổng giá cụ thể phải bằng số tiền khoản chia')
        return
      }
    }
    if (splitType === 'SHARES') {
      for (const id of selectedIds) {
        const w = shareWeights[id] ?? 1
        if (w < 1) {
          setError('Mỗi người phải có ít nhất 1 suất')
          return
        }
        bodyShares[id] = w
      }
    }
    const body = {
      title: title.trim(),
      amount,
      paidByMemberId: paidBy,
      splitType,
      participantMemberIds: selectedIds,
      percents: splitType === 'PERCENT' ? bodyPercents : undefined,
      exactAmounts: splitType === 'EXACT' ? bodyExact : undefined,
      shares: splitType === 'SHARES' ? bodyShares : undefined,
      receiptFileId,
    }
    setSubmitting(true)
    try {
      const snap = editing
        ? await updateExpense(groupId, sessionId, editing.id, body)
        : await addExpense(groupId, sessionId, body)
      onSaved(snap)
      if (editing) onCancelEdit?.()
      else resetCreateForm()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không lưu được khoản chia.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={(e) => void onSubmit(e)}
      className="rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 min-[900px]:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-semibold text-on-surface">
          {editing ? 'Sửa khoản chia' : 'Thêm khoản chia'}
        </h2>
        <span className="rounded-full bg-surface-high px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant">
          {editing ? 'Đang sửa' : `Khoản #${nextIndex}`}
        </span>
      </div>
      <p className="mt-1 text-xs text-on-surface-variant">
        Nhập tiền trước cũng được — khi có người vào nhóm sau, sửa khoản để chia lại.
      </p>

      {locked && lockReason ? (
        <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
          {lockReason}
        </p>
      ) : null}

      <label className="mt-4 block">
        <span className="text-[13px] font-medium text-on-surface">Số tiền (VND)</span>
        <input
          inputMode="numeric"
          value={amountText}
          onChange={(e) => setAmountText(formatDongInput(e.target.value))}
          placeholder="0"
          disabled={locked}
          className="font-mono mt-1.5 h-12 w-full rounded-lg bg-white px-3 text-2xl font-semibold tracking-tight text-on-surface outline-none ring-1 ring-inset ring-outline-variant placeholder:text-outline focus:ring-2 focus:ring-primary disabled:bg-surface-high disabled:text-on-surface-variant"
        />
      </label>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="text-[13px] font-medium text-on-surface">Tên khoản</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={locked}
            className="mt-1.5 h-11 w-full rounded-lg bg-white px-3 text-base text-on-surface outline-none ring-1 ring-inset ring-outline-variant focus:ring-2 focus:ring-primary disabled:bg-surface-high disabled:text-on-surface-variant min-[900px]:text-sm"
          />
        </label>
        <SelectField
          label="Người ứng trước"
          value={paidBy}
          onChange={setPaidBy}
          disabled={locked}
          options={members.map((m) => ({
            value: m.id,
            label: m.isMe ? `${m.nickname} (Bạn)` : m.nickname,
          }))}
        />
      </div>
      {roundingTip ? (
        <p className="mt-2 rounded-lg bg-warning-container/80 px-3 py-2 text-[11px] text-on-warning-container">
          {roundingTip}
        </p>
      ) : null}

      <div className="mt-4">
        <p className="text-[13px] font-medium text-on-surface">Ảnh hóa đơn (tuỳ chọn)</p>
        <div className="mt-2 flex items-center gap-3">
          <label
            className={`inline-flex h-10 items-center rounded-lg bg-surface-high px-3 text-xs font-semibold text-on-surface ring-1 ring-outline-variant/60 ${
              locked || receiptBusy ? 'pointer-events-none opacity-60' : 'cursor-pointer'
            }`}
          >
            <SpinnerLabel
              loading={receiptBusy}
              label={receiptFileId ? 'Đổi ảnh' : 'Chọn ảnh'}
              loadingLabel="Đang nén…"
            />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={locked || receiptBusy}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null
                e.target.value = ''
                void onPickReceipt(f)
              }}
            />
          </label>
          {receiptFileId ? (
            <button
              type="button"
              disabled={locked || receiptBusy}
              onClick={() => {
                setReceiptFileId(null)
                setReceiptPreview(null)
              }}
              className="text-xs font-medium text-error"
            >
              Gỡ ảnh
            </button>
          ) : null}
        </div>
        {receiptPreview ? (
          <img
            src={receiptPreview}
            alt="Hóa đơn"
            className="mt-2 max-h-28 rounded-lg object-cover ring-1 ring-outline-variant/50"
          />
        ) : receiptFileId ? (
          <p className="mt-2 text-[11px] text-success">Đã gắn hóa đơn</p>
        ) : null}
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={() => setSplitOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 rounded-xl bg-surface-low px-3 py-2.5 text-left ring-1 ring-outline-variant/50"
        >
          <span>
            <span className="block text-[13px] font-medium text-on-surface">Ai chia</span>
            <span className="block text-[11px] text-on-surface-variant">{splitSummary} · có thể sửa sau</span>
          </span>
          <span className="text-xs font-semibold text-primary">{splitOpen ? 'Thu gọn' : 'Chỉnh'}</span>
        </button>
      </div>

      {lateJoiners.length > 0 ? (
        <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
          {lateJoiners.length} người vào nhóm sau khoản này
          {lateJoiners.length <= 3 ? ` (${lateJoiners.map((m) => m.nickname).join(', ')})` : ''}. Bấm
          “Chọn tất cả” rồi cập nhật để chia đều lại.
        </p>
      ) : null}

      {splitOpen ? (
        <>
      <fieldset className="mt-4">
        <legend className="text-[13px] font-medium text-on-surface">Cách chia</legend>
        <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg bg-surface-high p-1 sm:grid-cols-4">
          {splitOptions.map((opt) => {
            const active = splitType === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                disabled={locked}
                onClick={() => onPickSplitType(opt.id)}
                className={`h-9 rounded-md text-xs font-semibold transition-colors duration-100 ${
                  active ? 'bg-surface-lowest text-primary shadow-card' : 'text-on-surface-variant'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
        {splitType === 'SHARES' ? (
          <p className="mt-2 text-[11px] text-on-surface-variant">
            Ví dụ 7 người chơi nhưng 6 trong nhóm: tăng 1 người lên 2 suất. Tổng hiện tại:{' '}
            <span className="font-semibold text-on-surface">{totalShareUnits} suất</span>
          </p>
        ) : null}
      </fieldset>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-[13px] font-medium text-on-surface">
          Chọn người chia ({selected.size}/{members.length} người)
        </p>
        <button
          type="button"
          onClick={selectAll}
          disabled={locked}
          className="rounded-full bg-surface-variant px-2.5 py-1 text-[11px] font-semibold text-primary"
        >
          {selected.size === members.length ? 'Bỏ chọn' : 'Chọn tất cả'}
        </button>
      </div>

      <ul className="mt-2 divide-y divide-outline-variant/50">
        {members.map((m) => {
          const on = selected.has(m.id)
          const isLate = Boolean(editing) && !originalSplitIds.has(m.id)
          let share = 0
          if (on && splitType === 'EQUAL') share = equalShares[m.id] ?? 0
          if (on && splitType === 'SHARES') share = weightedShares[m.id] ?? 0
          if (on && splitType === 'EXACT') share = parseVndInput(exacts[m.id] || '') ?? 0
          const units = shareWeights[m.id] ?? 1
          return (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={locked}
                  onChange={() => toggle(m.id)}
                  className="size-4 accent-primary"
                />
                <span className="min-w-0 truncate text-sm text-on-surface">
                  {m.nickname}
                  {m.isMe ? ' (Bạn)' : ''}
                  {isLate ? (
                    <span className="ml-1.5 rounded-full bg-warning-container px-1.5 py-0.5 text-[10px] font-semibold text-on-warning-container">
                      Mới
                    </span>
                  ) : null}
                </span>
              </label>
              {splitType === 'SHARES' && on ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={locked || units <= 1}
                    onClick={() => bumpShare(m.id, -1)}
                    className="flex size-8 items-center justify-center rounded-md bg-surface-high text-sm font-semibold text-on-surface ring-1 ring-outline-variant/60 disabled:opacity-40"
                    aria-label="Giảm suất"
                  >
                    −
                  </button>
                  <span className="font-mono w-8 text-center text-sm font-semibold text-on-surface">{units}</span>
                  <button
                    type="button"
                    disabled={locked || units >= MAX_SHARES}
                    onClick={() => bumpShare(m.id, 1)}
                    className="flex size-8 items-center justify-center rounded-md bg-surface-high text-sm font-semibold text-on-surface ring-1 ring-outline-variant/60 disabled:opacity-40"
                    aria-label="Tăng suất"
                  >
                    +
                  </button>
                  <span className="font-mono min-w-[4.5rem] text-right text-sm text-on-surface-variant">
                    {formatDong(share)}
                  </span>
                </div>
              ) : null}
              {splitType === 'PERCENT' && on ? (
                <input
                  inputMode="numeric"
                  value={percents[m.id] ?? ''}
                  disabled={locked}
                  onChange={(e) => setPercents((p) => ({ ...p, [m.id]: e.target.value.replace(/[^\d]/g, '') }))}
                  className="font-mono h-9 w-16 rounded-md bg-white px-2 text-right text-base text-on-surface outline-none ring-1 ring-outline-variant focus:ring-2 focus:ring-primary min-[900px]:h-8 min-[900px]:text-sm"
                  placeholder="%"
                />
              ) : null}
              {splitType === 'EXACT' && on ? (
                <input
                  inputMode="numeric"
                  value={exacts[m.id] ?? ''}
                  disabled={locked}
                  onChange={(e) => setExacts((p) => ({ ...p, [m.id]: formatDongInput(e.target.value) }))}
                  className="font-mono h-9 w-24 rounded-md bg-white px-2 text-right text-base text-on-surface outline-none ring-1 ring-outline-variant focus:ring-2 focus:ring-primary min-[900px]:h-8 min-[900px]:text-sm"
                />
              ) : null}
              {splitType !== 'PERCENT' && splitType !== 'EXACT' && splitType !== 'SHARES' ? (
                <span className="font-mono text-sm text-on-surface-variant">
                  {on ? formatDong(share) : '0đ'}
                </span>
              ) : null}
              {splitType === 'PERCENT' && !on ? (
                <span className="font-mono text-sm text-on-surface-variant">0đ</span>
              ) : null}
              {splitType === 'EXACT' && !on ? (
                <span className="font-mono text-sm text-on-surface-variant">0đ</span>
              ) : null}
              {splitType === 'SHARES' && !on ? (
                <span className="font-mono text-sm text-on-surface-variant">0đ</span>
              ) : null}
            </li>
          )
        })}
      </ul>
        </>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-stretch">
        {editing ? (
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="min-h-12 w-full shrink-0 sm:w-auto"
            disabled={submitting}
            onClick={() => {
              resetCreateForm()
              onCancelEdit?.()
            }}
          >
            Huỷ sửa
          </Button>
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="min-h-12 w-full shrink-0 py-3.5 sm:flex-1"
          loading={submitting}
          disabled={locked}
        >
          {submitting ? 'Đang lưu…' : editing ? 'Cập nhật & Tính lại' : 'Lưu & Tính lại tối ưu'}
        </Button>
      </div>
    </form>
  )
}
