import { useEffect, useState } from 'react'

import { enableWebPush, syncWebPush } from '@/features/notifications/lib/push'

const DISMISS_KEY = 'chial.push.prompt.dismissed'

export function PushPrompt() {
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    void syncWebPush().then((status) => {
      if (cancelled) return
      if (status === 'on' || status === 'denied' || status === 'unsupported') return
      try {
        if (status === 'prompt' && localStorage.getItem(DISMISS_KEY) === '1') return
      } catch {
        // ignore
      }
      if (status === 'need-pwa' || status === 'prompt') setShow(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!show) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[55] flex justify-center px-4"
      style={{ bottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-surface-lowest px-4 py-3 text-sm text-on-surface shadow-[0_8px_24px_rgb(27_28_26/0.14)] ring-1 ring-outline-variant/80">
        <p className="min-w-0 flex-1">
          <span className="font-display font-semibold">Bật thông báo hệ thống</span>
          <span className="mt-0.5 block text-xs text-on-surface-variant">
            {error ?? 'Hiện banner như Zalo/Messenger khi có tin mới — kể cả đang mở app.'}
          </span>
        </p>
        <button
          type="button"
          disabled={busy}
          className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
          onClick={() => {
            setBusy(true)
            setError(null)
            void enableWebPush()
              .then(() => setShow(false))
              .catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Không bật được thông báo')
                setBusy(false)
              })
          }}
        >
          {busy ? 'Đang bật…' : 'Bật'}
        </button>
        <button
          type="button"
          className="shrink-0 text-xs font-medium text-on-surface-variant"
          onClick={() => {
            try {
              localStorage.setItem(DISMISS_KEY, '1')
            } catch {
              // ignore
            }
            setShow(false)
          }}
        >
          Để sau
        </button>
      </div>
    </div>
  )
}
