import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { isStandalone, usePwaInstall } from '@/features/pwa/hooks/usePwaInstall'
import { routes } from '@/shared/config/routes'

const UPDATE_CHECK_THROTTLE_MS = 60_000
const UPDATE_CHECK_INTERVAL_MS = 30 * 60_000

export function PwaToasts() {
  const { canInstall, showIosTip, install, dismiss } = usePwaInstall()
  const [needRefresh, setNeedRefresh] = useState(false)
  const [updating, setUpdating] = useState(false)
  const updateSwRef = useRef<(() => Promise<void>) | null>(null)
  const reloadingRef = useRef(false)

  // Register SW after first paint. Doing it immediately on a cold iPhone visit
  // can claim the page before the main JS finishes and leave a blank shell.
  useEffect(() => {
    let cancelled = false
    let cleanupListeners: (() => void) | null = null

    const timer = window.setTimeout(() => {
      void import('virtual:pwa-register')
        .then(({ registerSW }) => {
          if (cancelled) return
          const standalone = isStandalone()

          const updateSW = registerSW({
            immediate: true,
            onNeedRefresh() {
              if (cancelled) return
              // Only prompt inside installed PWA; regular browser tabs update on navigation.
              if (standalone) {
                setNeedRefresh(true)
              }
            },
            onRegisteredSW(swUrl, registration) {
              if (cancelled || !registration || !standalone) return

              let lastCheck = Date.now()
              const checkForUpdate = async () => {
                if (cancelled || !navigator.onLine) return
                if (registration.installing) return
                const now = Date.now()
                if (now - lastCheck < UPDATE_CHECK_THROTTLE_MS) return
                lastCheck = now
                try {
                  const resp = await fetch(swUrl, {
                    cache: 'no-store',
                    headers: { 'cache-control': 'no-cache' },
                  })
                  if (resp.status === 200) {
                    await registration.update()
                  }
                } catch {
                  // Offline or transient network error — try again on next resume.
                }
              }

              const onVisibility = () => {
                if (document.visibilityState === 'visible') {
                  void checkForUpdate()
                }
              }
              const onOnline = () => void checkForUpdate()
              const onPageShow = (event: PageTransitionEvent) => {
                if (event.persisted) void checkForUpdate()
              }

              document.addEventListener('visibilitychange', onVisibility)
              window.addEventListener('online', onOnline)
              window.addEventListener('pageshow', onPageShow)
              const intervalId = window.setInterval(() => {
                if (document.visibilityState === 'visible') {
                  void checkForUpdate()
                }
              }, UPDATE_CHECK_INTERVAL_MS)

              cleanupListeners = () => {
                document.removeEventListener('visibilitychange', onVisibility)
                window.removeEventListener('online', onOnline)
                window.removeEventListener('pageshow', onPageShow)
                window.clearInterval(intervalId)
              }
            },
          })

          updateSwRef.current = updateSW
        })
        .catch(() => {})
    }, 2500)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      cleanupListeners?.()
    }
  }, [])

  function applyUpdate() {
    if (reloadingRef.current) return
    reloadingRef.current = true
    setUpdating(true)
    const run = updateSwRef.current
    if (run) {
      void run().catch(() => {
        reloadingRef.current = false
        setUpdating(false)
      })
    } else {
      window.location.reload()
    }
  }

  if (!needRefresh && !canInstall && !showIosTip) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ bottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
    >
      {needRefresh ? (
        <div
          role="status"
          className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-surface-lowest px-4 py-3 text-sm text-on-surface shadow-[0_8px_24px_rgb(27_28_26/0.14)] ring-1 ring-primary/30"
        >
          <p className="min-w-0 flex-1">
            <span className="font-display font-semibold">Có bản cập nhật mới</span>
            <span className="mt-0.5 block text-xs text-on-surface-variant">
              Cập nhật ChiaLẹ mà không cần tắt app.
            </span>
          </p>
          <button
            type="button"
            disabled={updating}
            className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-60"
            onClick={applyUpdate}
          >
            {updating ? 'Đang tải…' : 'Cập nhật'}
          </button>
          <button
            type="button"
            disabled={updating}
            className="shrink-0 text-xs font-medium text-on-surface-variant disabled:opacity-50"
            onClick={() => setNeedRefresh(false)}
          >
            Để sau
          </button>
        </div>
      ) : null}

      {canInstall ? (
        <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-surface-lowest px-4 py-3 text-sm text-on-surface shadow-[0_8px_24px_rgb(27_28_26/0.14)] ring-1 ring-outline-variant/80">
          <p className="min-w-0 flex-1">
            <span className="font-display font-semibold">Cài ChiaLẹ</span>
            <span className="mt-0.5 block text-xs text-on-surface-variant">Mở nhanh như app trên màn hình chính.</span>
          </p>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            onClick={() => void install()}
          >
            Cài
          </button>
          <button type="button" className="shrink-0 text-xs font-medium text-on-surface-variant" onClick={dismiss}>
            Đóng
          </button>
        </div>
      ) : null}

      {showIosTip && !canInstall ? (
        <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-surface-lowest px-4 py-3 text-sm text-on-surface shadow-[0_8px_24px_rgb(27_28_26/0.14)] ring-1 ring-outline-variant/80">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display font-semibold">Thêm ChiaLẹ ra Home</p>
              <p className="mt-1 text-xs text-on-surface-variant">
                Safari → Chia sẻ → Thêm vào Màn hình chính. Cần để nhận thông báo trên iPhone.
              </p>
              <Link
                to={routes.iosInstall}
                onClick={dismiss}
                className="mt-2 inline-flex text-xs font-semibold text-primary"
              >
                Xem ảnh các bước
              </Link>
            </div>
            <button type="button" className="shrink-0 text-xs font-medium text-on-surface-variant" onClick={dismiss}>
              Đóng
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
