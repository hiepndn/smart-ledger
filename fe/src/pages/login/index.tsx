import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { AuthCard } from '@/features/auth'
import { hasRememberedSession, restoreSession } from '@/features/auth/api/session'
import { BrandMark } from '@/shared/ui/BrandMark'
import { routes } from '@/shared/config/routes'

const bullets = [
  'Chia đều, theo % hoặc theo số tiền riêng từng người',
  'Giải thích rõ ràng từng đồng cần trả với 1 chạm',
  'Phân tách khoản hôm nay và các buổi chơi trước',
]

export function LoginPage() {
  const navigate = useNavigate()
  const [restoring, setRestoring] = useState(() => hasRememberedSession())

  useEffect(() => {
    if (!hasRememberedSession()) {
      setRestoring(false)
      return
    }
    let cancelled = false
    restoreSession()
      .then((me) => {
        if (cancelled || !me) return
        navigate(me.isAdmin ? routes.admin : routes.home, { replace: true })
      })
      .catch(() => {
        // network — show the form so they can retry
      })
      .finally(() => {
        if (!cancelled) setRestoring(false)
      })
    return () => {
      cancelled = true
    }
  }, [navigate])

  if (restoring) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-6 text-sm text-on-surface-variant">
        Đang đăng nhập lại…
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-background text-on-background min-[900px]:grid min-[900px]:grid-cols-2">
      <section className="mx-auto w-full max-w-[440px] px-5 pt-6 pb-4 min-[900px]:mx-0 min-[900px]:flex min-[900px]:h-dvh min-[900px]:max-w-none min-[900px]:flex-col min-[900px]:px-12 min-[900px]:py-10">
        <Link to={routes.landing} aria-label="Về trang chủ ChiaLẹ">
          <BrandMark tagline="Gọn nhẹ, minh bạch từng đồng" />
        </Link>

        <div className="mt-8 min-[900px]:my-auto min-[900px]:max-w-md">
          <h1 className="font-display text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface min-[900px]:text-[40px] min-[900px]:leading-[48px] min-[900px]:tracking-[-0.5px]">
            Đi chơi vui, chia tiền khỏi nghĩ
          </h1>
          <p className="mt-3 text-sm leading-6 text-on-surface-variant min-[900px]:mt-4 min-[900px]:text-base min-[900px]:leading-7">
            <span className="min-[900px]:hidden">
              Đăng nhập để quản lý nhóm, tối ưu số lần chuyển khoản và lưu giữ hóa đơn chung.
            </span>
            <span className="hidden min-[900px]:inline">
              Tự động tối ưu số lần chuyển khoản trong nhóm, tách bạch từng buổi đi chơi và lưu sẵn mã QR ngân hàng cho cả hội.
            </span>
          </p>
          <ul className="mt-6 hidden space-y-3 min-[900px]:block">
            {bullets.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-on-surface">
                <CheckIcon />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-auto hidden pt-10 text-xs text-on-surface-variant min-[900px]:block">
          © 2026 ChiaLẹ • Đồng bộ tức thì giữa điện thoại và máy tính.
        </p>
      </section>

      <section className="mx-auto flex w-full max-w-[440px] flex-col px-5 pb-8 min-[900px]:mx-0 min-[900px]:h-dvh min-[900px]:max-w-none min-[900px]:items-center min-[900px]:justify-center min-[900px]:px-12">
        <div className="w-full max-w-[420px]">
          <AuthCard />
        </div>
        <p className="mt-6 text-center text-[11px] text-on-surface-variant min-[900px]:hidden">
          Dữ liệu thu chi và QR của nhóm được mã hóa phía máy chủ.
        </p>
      </section>
    </div>
  )
}

function CheckIcon() {
  return (
    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-surface-variant text-primary">
      <svg viewBox="0 0 12 12" className="size-3" fill="none" aria-hidden>
        <path
          d="M2.5 6.2 4.8 8.5 9.5 3.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  )
}
