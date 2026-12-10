import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api/client'
import {
  addMemberByUsername,
  deleteGroup,
  isPendingMember,
  leaveGroup,
  removeMember,
  renameGroup,
  updateGroupOptimizationMode,
  updateGroupRounding,
} from '@/features/members/api/members'
import {
  DEFAULT_OPTIMIZATION_MODE,
  OPTIMIZATION_MODE_OPTIONS,
  optimizationModeHint,
  optimizationModeLabel,
} from '@/features/groups/model/optimization'
import { roundingUnitHelp, roundingUnitLabel } from '@/features/groups/model/rounding'
import { roundingUnits } from '@/features/groups/model/schema'
import type { OptimizationMode } from '@/features/sessions/api/sessions'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'
import { BackLink } from '@/shared/ui/BackLink'
import { BusyOverlay } from '@/shared/ui/BusyOverlay'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/SelectField'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { initials } from '@/shared/lib/initials'
import { formatDong, sessionHeading } from '@/shared/lib/money'

import { sessionStatusClass, sessionStatusLabel } from './SessionCard'
import type { GroupWorkspaceContext } from './workspace-context'

export function InfoScreen() {
  const { group, groupId, members, sessions } = useOutletContext<GroupWorkspaceContext>()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [copied, setCopied] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(group.name)
  const [username, setUsername] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [roundingUnit, setRoundingUnit] = useState(group.roundingUnit)
  const [roundingBusy, setRoundingBusy] = useState(false)
  const groupOptimizationMode = group.optimizationMode ?? DEFAULT_OPTIMIZATION_MODE
  const [pendingMode, setPendingMode] = useState<OptimizationMode | null>(null)
  const [modeBusy, setModeBusy] = useState(false)
  const optimizationMode = pendingMode ?? groupOptimizationMode

  const isAdmin = members.some((m) => m.isMe && m.role === 'ADMIN')

  useEffect(() => {
    setRoundingUnit(group.roundingUnit)
  }, [group.roundingUnit])

  useEffect(() => {
    const warning = (location.state as { addMemberWarning?: string } | null)?.addMemberWarning
    if (!warning) return
    setError(warning)
    setShowAdd(true)
    navigate(location.pathname, { replace: true, state: null })
  }, [location.pathname, location.state, navigate])

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(group.inviteCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setError('Không sao chép được mã.')
    }
  }

  async function onAddMember(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await addMemberByUsername(groupId, username)
      setUsername('')
      setShowAdd(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.members(groupId) })
      await queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không gửi được lời mời.')
    } finally {
      setBusy(false)
    }
  }

  async function onRename(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await renameGroup(groupId, name)
      setRenaming(false)
      await queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được tên.')
    } finally {
      setBusy(false)
    }
  }

  async function onSaveRounding(unit: number) {
    if (!isAdmin || unit === group.roundingUnit) {
      setRoundingUnit(unit)
      return
    }
    setError(null)
    setRoundingBusy(true)
    setRoundingUnit(unit)
    try {
      await updateGroupRounding(groupId, unit)
      await queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
      await queryClient.invalidateQueries({ queryKey: queryKeys.groups })
    } catch (err) {
      setRoundingUnit(group.roundingUnit)
      setError(err instanceof ApiError ? err.message : 'Không đổi được đơn vị làm tròn.')
    } finally {
      setRoundingBusy(false)
    }
  }

  async function onSaveOptimizationMode(mode: OptimizationMode) {
    if (!isAdmin || mode === groupOptimizationMode) {
      return
    }
    setError(null)
    setModeBusy(true)
    setPendingMode(mode)
    try {
      await updateGroupOptimizationMode(groupId, mode)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.groups }),
        queryClient.invalidateQueries({ queryKey: queryKeys.sessions(groupId) }),
      ])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đổi được chế độ tối ưu.')
    } finally {
      setPendingMode(null)
      setModeBusy(false)
    }
  }

  async function onLeave() {
    if (!window.confirm('Rời nhóm này? Bạn sẽ không thấy các buổi chơi nữa.')) return
    setError(null)
    setBusy(true)
    try {
      await leaveGroup(groupId)
      await queryClient.invalidateQueries({ queryKey: queryKeys.groups })
      navigate(routes.home, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không rời được nhóm.')
    } finally {
      setBusy(false)
    }
  }

  async function onDeleteGroup() {
    setError(null)
    setBusy(true)
    try {
      await deleteGroup(groupId)
      await queryClient.invalidateQueries({ queryKey: queryKeys.groups })
      navigate(routes.home, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xoá được nhóm.')
      setConfirmDelete(false)
    } finally {
      setBusy(false)
    }
  }

  async function onRemoveMember(memberId: string, nickname: string) {
    const pending = members.some((m) => m.id === memberId && isPendingMember(m))
    if (!window.confirm(pending ? `Huỷ lời mời “${nickname}”?` : `Xoá “${nickname}” khỏi nhóm?`)) return
    setError(null)
    setRemovingId(memberId)
    setBusy(true)
    try {
      await removeMember(groupId, memberId)
      await queryClient.invalidateQueries({ queryKey: queryKeys.members(groupId) })
      await queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xoá được thành viên.')
    } finally {
      setBusy(false)
      setRemovingId(null)
    }
  }

  const inviteCard = (
    <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <p className="text-xs font-medium tracking-wide text-on-surface-variant uppercase">Mã mời tham gia nhóm</p>
      <p className="mt-1 text-xs text-on-surface-variant">
        Sao chép gửi bạn bè — họ đăng nhập rồi dán mã để vào nhóm
      </p>
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-surface-low px-3 py-3">
        <p className="font-mono text-lg font-bold tracking-wider text-primary">{group.inviteCode}</p>
        <button
          type="button"
          onClick={() => void copyCode()}
          className="inline-flex items-center gap-1 rounded-full bg-surface-variant px-3 py-1.5 text-[12px] font-semibold text-primary"
        >
          {copied ? 'Đã chép' : 'Sao chép'}
        </button>
      </div>
    </section>
  )

  const roundingCard = (
    <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <p className="text-xs font-medium tracking-wide text-on-surface-variant uppercase">
        Làm tròn khi chia tiền
      </p>
      <p className="mt-1 text-xs text-on-surface-variant">{roundingUnitHelp(roundingUnit)}</p>
      {roundingUnit > 1 ? (
        <p className="mt-2 rounded-lg bg-warning-container/80 px-3 py-2 text-[11px] text-on-warning-container">
          Phần lẻ dồn vào <span className="font-semibold">người ứng trước</span> từng khoản — không chia
          đều cho cả nhóm. Đổi mức chỉ áp dụng khoản thêm/sửa sau này.
        </p>
      ) : (
        <p className="mt-2 text-[11px] text-on-surface-variant">
          Đổi mức chỉ áp dụng khi thêm/sửa khoản mới; khoản đã lưu giữ số cũ.
        </p>
      )}
      {isAdmin ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {roundingUnits.map((unit) => {
            const active = unit === roundingUnit
            return (
              <button
                key={unit}
                type="button"
                disabled={roundingBusy || busy}
                onClick={() => void onSaveRounding(unit)}
                className={`h-10 rounded-full px-3.5 text-sm font-medium transition-colors duration-100 disabled:opacity-60 ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-high text-on-surface hover:bg-surface-highest'
                }`}
              >
                {roundingUnitLabel(unit)}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="inline-flex h-10 items-center rounded-full bg-primary px-3.5 text-sm font-medium text-on-primary">
            {roundingUnitLabel(roundingUnit)}
          </span>
          <span className="text-[11px] text-on-surface-variant">Chỉ trưởng nhóm được đổi</span>
        </div>
      )}
    </section>
  )

  const optimizationCard = (
    <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <p className="text-xs font-medium tracking-wide text-on-surface-variant uppercase">
        Kết quả thu chi tối ưu
      </p>
      {isAdmin ? (
        <div className="mt-3">
          <SelectField
            label="Chế độ tính lệnh chuyển khoản"
            value={optimizationMode}
            disabled={modeBusy || busy}
            options={OPTIMIZATION_MODE_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
            hint={
              modeBusy
                ? 'Đang áp dụng và tính lại các buổi đang mở…'
                : `${optimizationModeHint(optimizationMode)} Áp dụng cho buổi hiện tại và các buổi mới.`
            }
            onChange={(value) => void onSaveOptimizationMode(value as OptimizationMode)}
          />
        </div>
      ) : (
        <>
          <p className="mt-1 text-xs text-on-surface-variant">{optimizationModeHint(optimizationMode)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex h-10 items-center rounded-full bg-primary px-3.5 text-sm font-medium text-on-primary">
              {optimizationModeLabel(optimizationMode)}
            </span>
            <span className="text-[11px] text-on-surface-variant">Chỉ trưởng nhóm được đổi</span>
          </div>
        </>
      )}
    </section>
  )

  const memberList = (
    <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-on-surface">
          Thành viên trong nhóm ({members.length})
        </h2>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="text-xs font-semibold text-primary"
          >
            Mời
          </button>
        ) : null}
      </div>
      {showAdd ? (
        <form onSubmit={(e) => void onAddMember(e)} className="mt-3 space-y-2">
          <div className="flex gap-2">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="@username hoặc tên đăng nhập"
              autoCapitalize="none"
              autoCorrect="off"
              className="h-10 min-w-0 flex-1 rounded-lg px-3 text-base ring-1 ring-inset ring-outline-variant outline-none focus:ring-2 focus:ring-primary min-[900px]:text-sm"
            />
            <Button type="submit" disabled={!username.trim()} loading={busy}>
              {busy ? 'Đang gửi…' : 'Mời'}
            </Button>
          </div>
          <p className="text-[11px] text-on-surface-variant">
            Họ nhận thông báo và phải đồng ý mới vào nhóm
          </p>
        </form>
      ) : null}
      <ul className="mt-3 divide-y divide-outline-variant/50">
        {members.map((m) => {
          const pending = isPendingMember(m)
          return (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-surface-variant text-xs font-semibold text-primary">
                {initials(m.nickname)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-on-surface">
                {m.nickname}
                {m.isMe ? ' (Bạn)' : ''}
              </span>
              {pending ? (
                <span className="shrink-0 rounded-full bg-warning-container px-2 py-0.5 text-[11px] font-semibold text-on-warning-container">
                  Đang chờ
                </span>
              ) : (
                <span className="text-xs text-on-surface-variant">
                  {m.role === 'ADMIN' ? 'Trưởng nhóm' : 'Thành viên'}
                </span>
              )}
              {isAdmin && !m.isMe ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRemoveMember(m.id, m.nickname)}
                  className="shrink-0 text-xs font-semibold text-error disabled:opacity-50"
                >
                  <SpinnerLabel
                    loading={removingId === m.id}
                    label={pending ? 'Huỷ mời' : 'Xoá'}
                    loadingLabel={pending ? 'Đang huỷ…' : 'Đang xoá…'}
                  />
                </button>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )

  const sessionList = (
    <section className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <h2 className="font-display text-base font-semibold text-on-surface">
        Lịch sử buổi đi ({sessions.length})
      </h2>
      {sessions.length === 0 ? (
        <p className="mt-3 text-sm text-on-surface-variant">Chưa có buổi chơi.</p>
      ) : (
        <ul className="mt-3 divide-y divide-outline-variant/50">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-on-surface">{sessionHeading(s.title, s.sessionDate)}</p>
                <p className="text-xs text-on-surface-variant">
                  {s.expenseCount} khoản chi · Tổng {formatDong(s.totalAmount)}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${sessionStatusClass(s.status)}`}
              >
                {sessionStatusLabel(s.status)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-6">
      <header className="flex items-start justify-between gap-3 min-[900px]:hidden">
        <div>
          <BackLink to={routes.group(groupId)} replace>
            {group.name}
          </BackLink>
          <h1 className="mt-2 font-display text-xl font-bold text-on-surface">Thông tin nhóm</h1>
        </div>
        {isAdmin ? (
          <button
            type="button"
            onClick={() => setRenaming((v) => !v)}
            className="text-sm font-semibold text-primary"
          >
            Đổi tên
          </button>
        ) : null}
      </header>

      <header className="hidden items-start justify-between gap-4 min-[900px]:flex">
        <div>
          <h1 className="font-display text-[34px] leading-10 font-bold tracking-[-0.25px] text-on-surface">
            Thông tin nhóm — {group.name}
          </h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            Quản lý thành viên, mã mời và lịch sử các buổi đi chơi của nhóm.
          </p>
        </div>
        {isAdmin ? (
          <Button type="button" onClick={() => setShowAdd(true)}>
            Mời thành viên
          </Button>
        ) : null}
      </header>

      {renaming ? (
        <form onSubmit={onRename} className="mt-4 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 min-w-0 flex-1 rounded-lg px-3 text-base ring-1 ring-inset ring-outline-variant outline-none focus:ring-2 focus:ring-primary min-[900px]:text-sm"
          />
          <Button type="submit" loading={busy}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </Button>
        </form>
      ) : null}

      {error ? (
        <p className="mt-4 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">{error}</p>
      ) : null}
      {busy ? <BusyOverlay label="Đang xử lý…" /> : null}

      <div className="mt-4 space-y-4 min-[900px]:mt-6 min-[900px]:grid min-[900px]:grid-cols-[1.2fr_0.8fr] min-[900px]:items-start min-[900px]:gap-4 min-[900px]:space-y-0">
        <div className="space-y-4">
          <div className="min-[900px]:hidden">{inviteCard}</div>
          <div className="min-[900px]:hidden">{roundingCard}</div>
          <div className="min-[900px]:hidden">{optimizationCard}</div>
          {memberList}
          <div className="min-[900px]:hidden">{sessionList}</div>
        </div>
        <div className="hidden space-y-4 min-[900px]:block">
          {inviteCard}
          {roundingCard}
          {optimizationCard}
          {sessionList}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void onLeave()}
              disabled={busy}
              className="w-full rounded-lg bg-error-container px-4 py-2.5 text-sm font-semibold text-error disabled:opacity-60"
            >
              <SpinnerLabel loading={busy} label="Rời khỏi nhóm này" loadingLabel="Đang rời nhóm…" />
            </button>
            {isAdmin ? (
              confirmDelete ? (
                <div className="rounded-xl bg-error-container px-3 py-3 text-on-error-container">
                  <p className="text-sm font-semibold">Xoá nhóm “{group.name}”?</p>
                  <p className="mt-1 text-xs opacity-90">
                    Nhóm sẽ ẩn với mọi thành viên. Mã mời hết hiệu lực.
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
                      onClick={() => void onDeleteGroup()}
                      className="h-9 flex-1 rounded-lg bg-error px-3 text-sm font-semibold text-on-error"
                    >
                      <SpinnerLabel loading={busy} label="Xoá nhóm" loadingLabel="Đang xoá…" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                  className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-error ring-1 ring-error/40"
                >
                  Xoá nhóm
                </button>
              )
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-2 min-[900px]:hidden">
        <button
          type="button"
          onClick={() => void onLeave()}
          disabled={busy}
          className="w-full rounded-lg bg-error-container px-4 py-2.5 text-sm font-semibold text-error disabled:opacity-60"
        >
          <SpinnerLabel loading={busy} label="Rời khỏi nhóm này" loadingLabel="Đang rời nhóm…" />
        </button>
        {isAdmin ? (
          confirmDelete ? (
            <div className="rounded-xl bg-error-container px-3 py-3 text-on-error-container">
              <p className="text-sm font-semibold">Xoá nhóm “{group.name}”?</p>
              <p className="mt-1 text-xs opacity-90">
                Nhóm sẽ ẩn với mọi thành viên. Mã mời hết hiệu lực.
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
                  onClick={() => void onDeleteGroup()}
                  className="h-9 flex-1 rounded-lg bg-error px-3 text-sm font-semibold text-on-error"
                >
                  <SpinnerLabel loading={busy} label="Xoá nhóm" loadingLabel="Đang xoá…" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold text-error ring-1 ring-error/40"
            >
              Xoá nhóm
            </button>
          )
        ) : null}
      </div>
    </div>
  )
}
