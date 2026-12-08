import { Link, Navigate } from 'react-router-dom'

import { hasRememberedSession } from '@/features/auth/api/session'
import { BrandMark } from '@/shared/ui/BrandMark'
import { Button } from '@/shared/ui/Button'
import { routes } from '@/shared/config/routes'

import { PreviewCard } from './preview-card'

const features = [
  {
    title: 'Chia đều, theo % hoặc theo tiền',
    body: 'Chọn nhanh người tham gia với nút Chọn tất cả, xử lý gọn cả những món gọi riêng.',
    desktopBody:
      'Linh hoạt chọn từng người hoặc hàng loạt. Chọn tất cả chỉ với một chạm.',
    icon: IconSplit,
  },
  {
    title: 'Giải thích rõ từng đồng cần trả',
    body: 'Bấm nút info ngay người chi tiền để xem chi tiết từng khoản và toàn bộ buổi hôm nay với buổi trước.',
    desktopTitle: 'Minh bạch & tách theo buổi',
    desktopBody: 'Nút Info giải thích chi tiết tiền cần trả và gom nhóm từ buổi hôm nay với buổi chơi trước.',
    icon: IconInfo,
  },
  {
    title: 'Kho QR & Check bill một chạm',
    body: 'Mỗi nhóm có kho lưu trữ QR chuyển tiền và hóa đơn riêng, đối soát nhanh không cần lục tin nhắn.',
    desktopTitle: 'Kho QR & check bill nhanh',
    desktopBody: 'Lưu trữ riêng QR chuyển tiền và hóa đơn theo từng nhóm để chốt kèo cực nhanh.',
    icon: IconQr,
  },
]

export function LandingPage() {
  if (hasRememberedSession()) {
    return <Navigate to={routes.home} replace />
  }

  return (
    <div className="min-h-dvh bg-background text-on-background">
      <header className="sticky top-0 z-20 border-b border-outline-variant/50 bg-background/95">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 lg:h-16 lg:px-6">
          <Link to={routes.landing} aria-label="ChiaLẹ trang chủ">
            <BrandMark />
          </Link>
          <nav className="hidden items-center gap-8 text-sm font-medium text-on-surface-variant lg:flex">
            <a href="#tinh-nang" className="hover:text-on-surface">
              Tính năng
            </a>
            <a href="#cach-hoat-dong" className="hover:text-on-surface">
              Cách hoạt động
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Button to={routes.login} variant="plain" className="h-9 px-3">
              Đăng nhập
            </Button>
            <span className="lg:hidden">
              <Button to={`${routes.login}?mode=register`} size="md" className="h-9 rounded-full px-4 text-sm">
                Bắt đầu
              </Button>
            </span>
            <span className="hidden lg:inline-flex">
              <Button to={`${routes.login}?mode=register`} size="md" className="h-10 rounded-full px-4">
                Bắt đầu miễn phí
              </Button>
            </span>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-[1200px] gap-8 px-4 py-8 lg:grid-cols-2 lg:items-center lg:gap-12 lg:px-6 lg:py-16">
          <div>
            <p className="font-display text-xs font-semibold tracking-wide text-primary lg:text-sm">
              <span className="lg:hidden">Tối ưu chia tiền nhóm</span>
              <span className="hidden lg:inline">Ứng dụng chia tiền nhóm mobile-first</span>
            </p>
            <h1 className="mt-2 max-w-[16ch] font-display text-[28px] leading-[34px] font-bold tracking-[-0.25px] text-on-surface lg:max-w-none lg:text-[40px] lg:leading-[48px] lg:tracking-[-0.5px]">
              Đi chơi vui, chia tiền khỏi nghĩ
            </h1>
            <p className="mt-3 max-w-[42ch] text-[15px] leading-6 text-on-surface-variant lg:mt-4 lg:text-base lg:leading-7">
              <span className="lg:hidden">
                Gom hàng chục khoản ăn uống, tách bạch từng buổi chơi và tự động rút gọn số lần chuyển khoản trong nhóm chỉ còn vài chạm.
              </span>
              <span className="hidden lg:inline">
                Tự động tối ưu số lần chuyển khoản trong nhóm, tách bạch khoản hôm nay với các buổi trước và lưu sẵn mã QR ngân hàng cho cả hội.
              </span>
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button to={`${routes.login}?mode=register`} size="lg" className="w-full rounded-lg sm:w-auto">
                Tạo nhóm chia tiền ngay
              </Button>
              <Button
                to={routes.login}
                variant="ghost"
                size="lg"
                className="w-full sm:w-auto"
              >
                <span className="lg:hidden">Vào nhóm bằng mã mời</span>
                <span className="hidden lg:inline">Tham gia bằng mã mời</span>
              </Button>
            </div>
          </div>
          <PreviewCard />
        </section>

        <section id="tinh-nang" className="scroll-mt-16 bg-surface-low">
          <div className="mx-auto max-w-[1200px] px-4 py-10 lg:px-6 lg:py-16">
            <h2 className="max-w-[18ch] font-display text-2xl leading-[30px] font-bold tracking-tight text-on-surface lg:max-w-none lg:text-[34px] lg:leading-10">
              <span className="lg:hidden">Vì sao nhóm bạn sẽ thích ChiaLẹ</span>
              <span className="hidden lg:inline">Thiết kế cho những hội bạn đi chơi nhiều buổi</span>
            </h2>
            <p className="mt-2 hidden max-w-[52ch] text-on-surface-variant lg:block">
              Mọi thao tác chia tiền, giải thích công thức và đối soát hóa đơn đều nằm gọn trong một luồng mạch lạc.
            </p>
            <div className="mt-6 grid gap-3 lg:mt-10 lg:grid-cols-3 lg:gap-5">
              {features.map((feature) => (
                <article
                  key={feature.title}
                  className="rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/60 lg:p-5"
                >
                  <span className="flex size-9 items-center justify-center rounded-lg bg-surface-variant text-primary">
                    <feature.icon />
                  </span>
                  <h3 className="mt-3 font-display text-base font-semibold text-on-surface">
                    <span className="lg:hidden">{feature.title}</span>
                    <span className="hidden lg:inline">{feature.desktopTitle ?? feature.title}</span>
                  </h3>
                  <p className="mt-1.5 text-sm leading-5 text-on-surface-variant">
                    <span className="lg:hidden">{feature.body}</span>
                    <span className="hidden lg:inline">{feature.desktopBody}</span>
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="cach-hoat-dong" className="scroll-mt-16 px-4 py-8 lg:px-6 lg:py-12">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-5 rounded-2xl bg-surface-variant px-5 py-8 lg:flex-row lg:items-center lg:justify-between lg:px-10 lg:py-9">
            <div className="max-w-[40rem]">
              <h2 className="font-display text-xl font-bold tracking-tight text-on-surface lg:text-[22px]">
                <span className="lg:hidden">Sẵn sàng cho buổi đi chơi?</span>
                <span className="hidden lg:inline">Bắt đầu nhóm đầu tiên trong 30 giây</span>
              </h2>
              <p className="mt-2 text-sm leading-5 text-on-surface-variant lg:text-[15px]">
                <span className="lg:hidden">
                  Miễn phí hoàn toàn cho nhóm bạn bè, chạy mượt trên cả điện thoại và máy tính.
                </span>
                <span className="hidden lg:inline">
                  Tạo nhóm, gửi mã mời 12 ký tự cho bạn bè và chia ngay khoản đầu tiên.
                </span>
              </p>
            </div>
            <Button to={`${routes.login}?mode=register`} size="lg" className="w-full shrink-0 rounded-lg lg:w-auto">
              <span className="lg:hidden">Bắt đầu miễn phí</span>
              <span className="hidden lg:inline">Tạo nhóm miễn phí</span>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline-variant/40">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-1 px-4 py-5 text-xs text-on-surface-variant lg:flex-row lg:items-center lg:justify-between lg:px-6">
          <p>© 2026 ChiaLẹ • Gọn nhẹ, minh bạch từng đồng</p>
          <p className="hidden lg:block">Tối ưu cho điện thoại &amp; máy tính</p>
        </div>
      </footer>
    </div>
  )
}

function IconSplit() {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" aria-hidden>
      <circle cx="8.2" cy="7.6" r="4.3" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="8.2" cy="7.6" r="1.55" stroke="currentColor" strokeWidth="1.35" />
      <path
        d="M5.15 12.05a4.55 4.55 0 0 0 9.1 1.15 4.55 4.55 0 0 0-1.7-5.55"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function IconInfo() {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" aria-hidden>
      <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 9v5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="10" cy="6.4" r="0.9" fill="currentColor" />
    </svg>
  )
}

function IconQr() {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" aria-hidden>
      <rect x="3" y="3" width="5.6" height="5.6" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="11.4" y="3" width="5.6" height="5.6" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="3" y="11.4" width="5.6" height="5.6" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M12 12.2h2.4M16.2 12.2h.6M12 14.6h.8M14.2 14.6h2.6M12 17h4.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
