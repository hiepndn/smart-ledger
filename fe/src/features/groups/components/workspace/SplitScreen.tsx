import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'
import { useVisualViewportBox } from '@/shared/hooks/useKeyboardInset'
import { BackLink } from '@/shared/ui/BackLink'
import { BusyOverlay } from '@/shared/ui/BusyOverlay'
import { Button } from '@/shared/ui/Button'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { TextField } from '@/shared/ui/TextField'
import {
  createSession,
  getSession,
  type ExpenseDTO,
  type SessionSnapshotDTO,
} from '@/features/sessions/api/sessions'

import { ExpenseForm } from './ExpenseForm'
import { ExpenseList } from './ExpenseList'
import { SessionCard } from './SessionCard'
import { SettlementPanel } from './SettlementPanel'
import { activeMembers, type GroupWorkspaceContext } from './workspace-context'

export function SplitScreen() {
  const { group, groupId, members, sessions } = useOutletContext<GroupWorkspaceContext>()
  const splitMembers = activeMembers(members)
  const queryClient = useQueryClient()
  const [activeId, setActiveId] = useState(sessions[0]?.id ?? '')
  const [pane, setPane] = useState<'entry' | 'settle'>('entry')
  const [creating, setCreating] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [createTitle, setCreateTitle] = useState('Hôm nay')
  const [createError, setCreateError] = useState<string | null>(null)
  const [editingExpense, setEditingExpense] = useState<ExpenseDTO | null>(null)

  const active = sessions.find((s) => s.id === activeId) ?? sessions[0]
  const expensesLocked = active?.status === 'SETTLING' || active?.status === 'ARCHIVED'
  const expensesLockReason =
    active?.status === 'SETTLING'
      ? 'Buổi đang chốt — không thêm/sửa/xoá khoản. Đổi về “Đang mở” nếu cần chỉnh.'
      : active?.status === 'ARCHIVED'
        ? 'Buổi đã lưu trữ — không thêm/sửa/xoá khoản.'
        : null

  useEffect(() => {
    if (!activeId && sessions[0]) setActiveId(sessions[0].id)
  }, [sessions, activeId])

  useEffect(() => {
    setEditingExpense(null)
  }, [activeId])

  useEffect(() => {
    if (expensesLocked) setEditingExpense(null)
  }, [expensesLocked])

  const snapQuery = useQuery({
    queryKey: queryKeys.session(groupId, activeId),
    queryFn: () => getSession(groupId, activeId),
    enabled: Boolean(activeId),
  })

  function applySnap(snap: SessionSnapshotDTO) {
    queryClient.setQueryData(queryKeys.session(groupId, snap.id), snap)
    void queryClient.invalidateQueries({ queryKey: queryKeys.sessions(groupId) })
    void queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
  }

  function openCreateSession() {
    if (creating) return
    setCreateTitle('Hôm nay')
    setCreateError(null)
    setCreateOpen(true)
  }

  function closeCreateSession() {
    if (creating) return
    setCreateOpen(false)
    setCreateError(null)
  }

  async function onCreateSession(event: FormEvent) {
    event.preventDefault()
    const named = createTitle.trim() || 'Hôm nay'
    setCreateError(null)
    setCreating(true)
    try {
      const created = await createSession(groupId, named)
      await queryClient.invalidateQueries({ queryKey: queryKeys.sessions(groupId) })
      setActiveId(created.id)
      setPane('entry')
      setCreateOpen(false)
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Không tạo được buổi chơi.')
    } finally {
      setCreating(false)
    }
  }

  function onSessionDeleted(sessionId: string) {
    queryClient.removeQueries({ queryKey: queryKeys.session(groupId, sessionId) })
    void queryClient.invalidateQueries({ queryKey: queryKeys.sessions(groupId) })
    void queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) })
    setActiveId(sessions.find((s) => s.id !== sessionId)?.id ?? '')
  }

  const snap = snapQuery.data
  const confirmed = snap?.confirmedCount ?? 0
  const transferCount = snap?.transfers.length ?? 0

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-6">
      <header className="flex items-start justify-between gap-3 min-[900px]:hidden">
        <div className="min-w-0">
          <BackLink to={routes.home}>{group.name}</BackLink>
        </div>
        <Link
          to={routes.groupInfo(groupId)}
          replace
          className="h-9 shrink-0 rounded-full bg-surface-lowest px-3 text-sm font-medium text-on-surface ring-1 ring-outline-variant"
        >
          <span className="inline-flex h-full items-center">Thông tin</span>
        </Link>
      </header>

      <header className="hidden items-start justify-between gap-4 min-[900px]:flex">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[34px] leading-10 font-bold tracking-[-0.25px] text-on-surface">
              {group.name}
            </h1>
            <span className="font-mono rounded-md bg-surface-high px-2 py-0.5 text-xs font-semibold tracking-wide text-on-surface-variant">
              {group.inviteCode}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button to={routes.groupInfo(groupId)} replace variant="outline">
            Thông tin nhóm ({group.memberCount})
          </Button>
          <Button onClick={openCreateSession} loading={creating}>
            {creating ? 'Đang tạo…' : 'Tạo buổi chơi mới'}
          </Button>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-2 rounded-xl bg-surface-high p-1 min-[900px]:hidden">
        <button
          type="button"
          onClick={() => setPane('entry')}
          className={`h-10 rounded-lg text-sm font-semibold ${
            pane === 'entry' ? 'bg-surface-lowest text-on-surface shadow-card' : 'text-on-surface-variant'
          }`}
        >
          Nhập khoản chia
        </button>
        <button
          type="button"
          onClick={() => setPane('settle')}
          className={`h-10 rounded-lg text-sm font-semibold ${
            pane === 'settle' ? 'bg-surface-lowest text-on-surface shadow-card' : 'text-on-surface-variant'
          }`}
        >
          Đối soát & Bill{transferCount ? ` (${confirmed}/${transferCount})` : ''}
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between min-[900px]:hidden">
        <p className="text-xs font-medium text-on-surface-variant">Phân tách theo buổi đi chơi</p>
        <button
          type="button"
          onClick={openCreateSession}
          disabled={creating}
          className="text-xs font-semibold text-primary disabled:opacity-50"
        >
          <SpinnerLabel loading={creating} label="+ Tạo buổi mới" loadingLabel="Đang tạo…" />
        </button>
      </div>

      {createError && !createOpen ? (
        <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
          {createError}
        </p>
      ) : null}

      {sessions.length === 0 ? (
        <div className="mt-4 rounded-2xl bg-surface-lowest p-6 text-center ring-1 ring-outline-variant/70">
          <p className="text-sm text-on-surface-variant">Chưa có buổi chơi. Tạo buổi đầu để bắt đầu chia tiền.</p>
          <Button className="mt-4" onClick={openCreateSession} loading={creating}>
            {creating ? 'Đang tạo…' : 'Tạo buổi chơi mới'}
          </Button>
        </div>
      ) : (
        <div
          className={`mt-3 min-[900px]:mt-6 ${
            sessions.length > 2
              ? 'max-h-[15.5rem] overflow-y-auto overscroll-contain pr-0.5 min-[900px]:max-h-[7.75rem]'
              : ''
          }`}
        >
          <ul className="space-y-2 min-[900px]:grid min-[900px]:grid-cols-2 min-[900px]:gap-3 min-[900px]:space-y-0">
            {sessions.map((sess) => (
              <li key={sess.id} className="min-w-0">
                <SessionCard
                  groupId={groupId}
                  session={sess}
                  selected={sess.id === activeId}
                  onSelect={() => setActiveId(sess.id)}
                  onUpdated={applySnap}
                  onDeleted={onSessionDeleted}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      {active && members.length === 0 ? (
        <p className="mt-4 text-sm text-on-surface-variant">Đang tải thành viên…</p>
      ) : null}

      {active && members.length > 0 ? (
        <div className="mt-4 grid gap-4 min-[900px]:mt-6 min-[900px]:grid-cols-2 min-[900px]:items-start">
          <div className={`space-y-4 ${pane === 'entry' ? '' : 'hidden min-[900px]:block'}`}>
            <ExpenseForm
              groupId={groupId}
              sessionId={active.id}
              members={splitMembers}
              nextIndex={(snap?.expenseCount ?? active.expenseCount) + 1}
              roundingUnit={group.roundingUnit}
              locked={expensesLocked}
              lockReason={expensesLockReason}
              editing={expensesLocked ? null : editingExpense}
              onCancelEdit={() => setEditingExpense(null)}
              onSaved={(snap) => {
                applySnap(snap)
                setEditingExpense(null)
              }}
            />
            {snap ? (
              <ExpenseList
                groupId={groupId}
                sessionId={active.id}
                expenses={snap.expenses}
                members={splitMembers}
                locked={expensesLocked}
                onUpdated={applySnap}
                onEdit={(expense) => {
                  if (expensesLocked) return
                  setEditingExpense(expense)
                  setPane('entry')
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            ) : null}
          </div>
          <div className={pane === 'settle' ? '' : 'hidden min-[900px]:block'}>
            {snapQuery.isLoading ? (
              <p className="text-sm text-on-surface-variant">Đang tải bảng đối soát…</p>
            ) : snap ? (
              <SettlementPanel groupId={groupId} members={splitMembers} snap={snap} onUpdated={applySnap} />
            ) : (
              <p className="text-sm text-on-surface-variant">Chọn một buổi chơi để xem đối soát.</p>
            )}
          </div>
        </div>
      ) : null}

      {createOpen ? (
        <CreateSessionSheet
          title={createTitle}
          error={createError}
          busy={creating}
          onTitleChange={setCreateTitle}
          onClose={closeCreateSession}
          onSubmit={(e) => void onCreateSession(e)}
        />
      ) : null}
      {creating ? <BusyOverlay label="Đang tạo buổi chơi…" /> : null}
    </div>
  )
}

function CreateSessionSheet({
  title,
  error,
  busy,
  onTitleChange,
  onClose,
  onSubmit,
}: {
  title: string
  error: string | null
  busy: boolean
  onTitleChange: (value: string) => void
  onClose: () => void
  onSubmit: (event: FormEvent) => void
}) {
  const titleId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const viewport = useVisualViewportBox()

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div
      className="fixed z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      style={{
        top: viewport.top,
        left: viewport.left,
        width: viewport.width,
        height: viewport.height,
      }}
      role="dialog"
      aria-modal
      aria-labelledby={titleId}
      onClick={busy ? undefined : onClose}
    >
      <form
        className="w-full max-w-md rounded-t-3xl bg-surface-lowest p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-card sm:rounded-3xl sm:pb-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold text-on-surface">
              Tên buổi chơi
            </h2>
            <p className="mt-0.5 text-sm text-on-surface-variant">Đặt tên rồi mới tạo — không thoát ra màn hình trống.</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-full bg-surface-high px-3 py-1 text-xs font-semibold text-on-surface disabled:opacity-40"
          >
            Huỷ
          </button>
        </div>

        <div className="mt-4">
          <TextField
            ref={inputRef}
            label="Tên buổi"
            autoComplete="off"
            enterKeyHint="done"
            value={title}
            disabled={busy}
            onChange={(e) => onTitleChange(e.target.value)}
          />
        </div>

        {error ? (
          <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">{error}</p>
        ) : null}

        <div className="mt-4 flex gap-2">
          <Button type="button" variant="outline" className="flex-1" disabled={busy} onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" className="flex-1" loading={busy}>
            {busy ? 'Đang tạo…' : 'Tạo buổi'}
          </Button>
        </div>
      </form>
    </div>
  )
}
