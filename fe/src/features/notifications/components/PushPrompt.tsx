import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  dismissPushPrompt,
  enableWebPush,
  isPushEnabledOnThisDevice,
  isPushPromptDismissed,
  needsIosHomeScreen,
  syncWebPush,
} from '@/features/notifications/lib/push'
import { routes } from '@/shared/config/routes'
import { SpinnerLabel } from '@/shared/ui/Spinner'

export function PushPrompt() {
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [needHome, setNeedHome] = useState(false)

  useEffect(() => {
    if (isPushEnabledOnThisDevice() || isPushPromptDismissed()) return
    let cancelled = false
    void syncWebPush().then((status) => {
      if (cancelled) return
      if (status === 'on' || status === 'denied' || status === 'unsupported') return
      setNeedHome(status === 'need-pwa' || needsIosHomeScreen())
      setShow(true)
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
          <span className="font-display font-semibold">
            {needHome ? 'Thêm ChiaLẹ ra Home' : 'Bật thông báo hệ thống'}
          </span>
          <span className="mt-0.5 block text-xs text-on-surface-variant">
            {error ??
              (needHome
                ? 'iPhone chỉ nhận banner khi mở từ icon Home. Xem ảnh 4 bước.'
                : 'Hiện banner khi có tin mới. Để sau vẫn bật lại trong Tài khoản.')}
          </span>
        </p>
        {needHome ? (
          <Link
            to={routes.iosInstall}
            className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            onClick={() => setShow(false)}
          >
            Xem
          </Link>
        ) : (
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
            <SpinnerLabel loading={busy} label="Bật" loadingLabel="Đang bật…" />
          </button>
        )}
        <button
          type="button"
          className="shrink-0 text-xs font-medium text-on-surface-variant"
          onClick={() => {
            dismissPushPrompt()
            setShow(false)
          }}
        >
          Để sau
        </button>
      </div>
    </div>
  )
}
