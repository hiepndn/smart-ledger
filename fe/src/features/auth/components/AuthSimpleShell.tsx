import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { BrandMark } from '@/shared/ui/BrandMark'
import { routes } from '@/shared/config/routes'

export function AuthSimpleShell({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="min-h-dvh bg-background text-on-background">
      <div className="mx-auto flex w-full max-w-[440px] flex-col px-5 py-6">
        <Link to={routes.landing} aria-label="Về trang chủ ChiaLẹ">
          <BrandMark tagline="Gọn nhẹ, minh bạch từng đồng" />
        </Link>
        <div className="mt-10">
          <h1 className="font-display text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-on-surface-variant">{description}</p>
        </div>
        <section className="mt-6 rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 sm:p-6">
          {children}
        </section>
      </div>
    </div>
  )
}
