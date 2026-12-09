import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api/client'
import { joinGroup } from '@/features/members/api/members'
import { Button } from '@/shared/ui/Button'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'

export function useHomeActions() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [joinOpen, setJoinOpen] = useState(false)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onJoin(event: FormEvent) {
    event.preventDefault()
    const normalized = code.replace(/\s+/g, '').toUpperCase()
    if (normalized.length < 8 || normalized.length > 16) {
      setMessage('Nhập mã mời nhóm (12 ký tự).')
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const group = await joinGroup(normalized)
      await queryClient.invalidateQueries({ queryKey: queryKeys.groups })
      navigate(routes.group(group.id))
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Không vào được nhóm.')
    } finally {
      setBusy(false)
    }
  }

  const createButton = (
    <Button
      to={routes.groupNew}
      size="lg"
      className="w-full gap-2 min-[900px]:h-10 min-[900px]:w-auto min-[900px]:px-4 min-[900px]:text-sm"
    >
      <PlusIcon />
      Tạo nhóm mới
    </Button>
  )

  const joinButton = (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full gap-2"
      onClick={() => {
        setMessage(null)
        setJoinOpen((open) => !open)
      }}
    >
      <KeyIcon />
      Nhập mã mời
    </Button>
  )

  const joinField = (
    <form onSubmit={(e) => void onJoin(e)} className="flex items-center gap-2">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="VD: K7M2N9PQWXYZ"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Mã mời"
        className="font-mono h-10 min-w-0 flex-1 rounded-lg bg-background px-3 text-base tracking-wider outline-none ring-1 ring-outline-variant focus:ring-2 focus:ring-primary min-[900px]:text-sm"
      />
      <Button type="submit" className="h-10 px-4 text-sm" loading={busy}>
        {busy ? 'Đang vào…' : 'Vào'}
      </Button>
    </form>
  )

  const joinCard = (
    <article className="rounded-2xl bg-surface-lowest px-5 py-4 shadow-card ring-1 ring-outline-variant/70">
      <p className="text-sm text-on-surface-variant">Vào nhanh bằng mã mời</p>
      <div className="mt-3">{joinField}</div>
      {message ? <p className="mt-2 text-xs text-on-surface-variant">{message}</p> : null}
    </article>
  )

  const joinPanel = joinOpen ? (
    <div className="mt-3 rounded-xl bg-surface-lowest p-3 ring-1 ring-outline-variant/70">
      {joinField}
      {message ? <p className="mt-2 text-xs text-on-surface-variant">{message}</p> : null}
    </div>
  ) : null

  return { createButton, joinButton, joinCard, joinPanel }
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden>
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function KeyIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden>
      <circle cx="6" cy="8" r="2.4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 8h5.2v2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
