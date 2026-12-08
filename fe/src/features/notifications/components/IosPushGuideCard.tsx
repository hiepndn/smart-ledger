import { Link } from 'react-router-dom'

import { needsIosHomeScreen } from '@/features/notifications/lib/push'
import { routes } from '@/shared/config/routes'

export function IosPushGuideCard() {
  if (!needsIosHomeScreen()) return null

  return (
    <section className="mt-4 rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
      <p className="font-display text-sm font-semibold text-on-surface">Thông báo trên iPhone</p>
      <p className="mt-1.5 text-sm leading-relaxed text-on-surface-variant">
        iPhone chỉ hiện banner ngoài màn hình chính khi bạn mở ChiaLẹ từ icon Home (PWA), không phải tab Safari. Làm 3
        bước: Safari → Chia sẻ → Thêm vào Màn hình chính → Thêm, rồi mở icon và bật thông báo.
      </p>
      <Link
        to={routes.iosInstall}
        className="mt-3 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
      >
        Xem ảnh các bước
      </Link>
    </section>
  )
}
