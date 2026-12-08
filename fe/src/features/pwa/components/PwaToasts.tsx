import { useRegisterSW } from 'virtual:pwa-register/react'

import { usePwaInstall } from '@/features/pwa/hooks/usePwaInstall'

export function PwaToasts() {
  const { canInstall, showIosTip, install, dismiss } = usePwaInstall()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh && !canInstall && !showIosTip) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ bottom: 'max(12px, env(safe-area-inset-bottom, 0px))' }}
    >
      {needRefresh ? (
        <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-on-surface px-4 py-3 text-sm text-surface shadow-[0_8px_24px_rgb(27_28_26/0.18)]">
          <p className="min-w-0 flex-1 font-medium">Có bản cập nhật mới.</p>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            onClick={() => void updateServiceWorker(true)}
          >
            Tải lại
          </button>
          <button
            type="button"
            className="shrink-0 text-xs font-medium text-surface/70"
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
                Safari → nút Chia sẻ → <span className="font-semibold text-on-surface">Thêm vào Màn hình chính</span>.
              </p>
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
