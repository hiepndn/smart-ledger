import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { ApiError } from '@/shared/api/client'
import { addMemberByUsername } from '@/features/members/api/members'
import { BusyOverlay } from '@/shared/ui/BusyOverlay'
import { Button } from '@/shared/ui/Button'
import { TextField } from '@/shared/ui/TextField'
import { routes } from '@/shared/config/routes'

import { createGroup } from '../api/groups'
import { roundingUnitHelp, roundingUnitLabel } from '../model/rounding'
import { createGroupSchema, roundingUnits } from '../model/schema'

function normalizeUsername(raw: string) {
  return raw.trim().replace(/^@+/, '')
}

export function CreateGroupForm() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [roundingUnit, setRoundingUnit] = useState<(typeof roundingUnits)[number]>(1)
  const [memberInput, setMemberInput] = useState('')
  const [usernames, setUsernames] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function addUsernameChip(raw: string) {
    const u = normalizeUsername(raw)
    if (!u) return
    setUsernames((prev) => (prev.some((x) => x.toLowerCase() === u.toLowerCase()) ? prev : [...prev, u]))
    setMemberInput('')
  }

  function onMemberKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',' || event.key === ' ') {
      event.preventDefault()
      addUsernameChip(memberInput)
    }
    if (event.key === 'Backspace' && !memberInput && usernames.length > 0) {
      setUsernames((prev) => prev.slice(0, -1))
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (memberInput.trim()) {
      addUsernameChip(memberInput)
    }
    const pending = memberInput.trim()
      ? [...usernames, normalizeUsername(memberInput)].filter(
          (u, i, arr) => u && arr.findIndex((x) => x.toLowerCase() === u.toLowerCase()) === i,
        )
      : usernames

    const parsed = createGroupSchema.safeParse({ name, roundingUnit })
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Kiểm tra lại form')
      return
    }
    setFieldError(null)
    setSubmitting(true)
    try {
      const group = await createGroup(parsed.data)
      const failed: string[] = []
      for (const username of pending) {
        try {
          await addMemberByUsername(group.id, username)
        } catch {
          failed.push(username)
        }
      }
      if (failed.length > 0) {
        navigate(routes.groupInfo(group.id), {
          replace: true,
          state: { addMemberWarning: `Không gửi được lời mời: ${failed.map((u) => `@${u}`).join(', ')}` },
        })
        return
      }
      navigate(routes.group(group.id), { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tạo được nhóm. Thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="space-y-5" onSubmit={(e) => void onSubmit(e)} noValidate aria-busy={submitting}>
      {submitting ? <BusyOverlay label="Đang tạo nhóm…" /> : null}
      <TextField
        label="Tên nhóm"
        autoComplete="off"
        value={name}
        disabled={submitting}
        onChange={(e) => setName(e.target.value)}
        error={fieldError ?? undefined}
      />

      <fieldset>
        <legend className="text-[13px] font-medium text-on-surface">Làm tròn khi chia tiền</legend>
        <p className="mt-1 text-xs text-on-surface-variant">{roundingUnitHelp(roundingUnit)}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {roundingUnits.map((unit) => {
            const active = unit === roundingUnit
            return (
              <button
                key={unit}
                type="button"
                disabled={submitting}
                onClick={() => setRoundingUnit(unit)}
                className={`h-10 rounded-full px-3.5 text-sm font-medium transition-colors duration-100 ${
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
        {roundingUnit > 1 ? (
          <p className="mt-2 rounded-lg bg-warning-container/80 px-3 py-2 text-[11px] text-on-warning-container">
            Ví dụ chọn 1.000đ: người khác trả số tròn, phần lẻ (vài trăm–vài nghìn) do{' '}
            <span className="font-semibold">người ứng trước</span> gánh trong khoản đó.
          </p>
        ) : null}
      </fieldset>

      <div>
        <label className="text-[13px] font-medium text-on-surface" htmlFor="create-group-members">
          Mời thành viên
        </label>
        <p className="mt-1 text-xs text-on-surface-variant">
          Nhập @username. Họ nhận thông báo và phải đồng ý mới vào nhóm.
        </p>
        {usernames.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {usernames.map((u) => (
              <li key={u}>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setUsernames((prev) => prev.filter((x) => x !== u))}
                  className="inline-flex items-center gap-1 rounded-full bg-surface-high px-2.5 py-1 text-xs font-medium text-on-surface"
                >
                  @{u}
                  <span aria-hidden>×</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-2 flex gap-2">
          <input
            id="create-group-members"
            value={memberInput}
            disabled={submitting}
            onChange={(e) => setMemberInput(e.target.value)}
            onKeyDown={onMemberKeyDown}
            onBlur={() => {
              if (memberInput.trim()) addUsernameChip(memberInput)
            }}
            placeholder="@username"
            autoCapitalize="none"
            autoCorrect="off"
            className="h-11 min-w-0 flex-1 rounded-lg bg-background px-3 text-base outline-none ring-1 ring-outline-variant focus:ring-2 focus:ring-primary min-[900px]:text-sm"
          />
          <Button
            type="button"
            variant="outline"
            disabled={submitting || !normalizeUsername(memberInput)}
            onClick={() => addUsernameChip(memberInput)}
          >
            Thêm
          </Button>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
          {error}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {submitting ? 'Đang tạo…' : 'Tạo nhóm'}
        </Button>
        {submitting ? (
          <Button type="button" variant="ghost" size="lg" className="w-full" disabled>
            Hủy
          </Button>
        ) : (
          <Button to={routes.home} variant="ghost" size="lg" className="w-full">
            Hủy
          </Button>
        )}
      </div>
    </form>
  )
}
