import { Link, useNavigate } from 'react-router-dom'

import { IosInstallSteps } from '@/features/pwa/components/IosInstallSteps'
import { isStandalonePwa, needsIosHomeScreen } from '@/features/notifications/lib/push'
import { routes } from '@/shared/config/routes'
import { BackLink } from '@/shared/ui/BackLink'

export function IosInstallPage() {
  const navigate = useNavigate()
  const alreadyInstalled = isStandalonePwa()
  const showIosHint = needsIosHomeScreen()

  function goBack() {
    if (window.history.length > 1) {
      navigate(-1)
      return
    }
    navigate(routes.landing)
  }

  return (
    <div className="min-h-dvh bg-background text-on-background">
    <div className="mx-auto w-full max-w-[720px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-8">
      <header className="flex items-center gap-3 min-[900px]:hidden">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 rounded-full bg-surface-lowest py-2 pr-3.5 pl-2.5 text-sm font-semibold text-primary ring-1 ring-outline-variant/80"
          aria-label="Quay lại"
        >
          <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden>
            <path
              d="M10 3.5 5.5 8 10 12.5"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Quay lại
        </button>
      </header>

      <div className="mt-4 min-[900px]:mt-0">
        <div className="mb-2 hidden min-[900px]:block">
          <BackLink to={routes.landing}>Trang chủ</BackLink>
        </div>
        <h1 className="font-display text-xl font-bold tracking-[-0.2px] text-on-surface min-[900px]:text-[28px] min-[900px]:leading-9">
          Cài ChiaLẹ trên iPhone
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
          Trên iPhone, thông báo đẩy chỉ chạy sau khi thêm app ra Màn hình chính và mở từ icon đó. Làm lần lượt 4 bước
          dưới đây.
        </p>
      </div>

      {alreadyInstalled ? (
        <p className="mt-4 rounded-2xl bg-success-container px-4 py-3 text-sm text-on-success-container">
          Máy này đã mở ChiaLẹ như app. Vào Hồ sơ → Nhắc nợ để bật hoặc gửi thử thông báo đẩy.
        </p>
      ) : showIosHint ? (
        <p className="mt-4 rounded-2xl bg-warning-container/70 px-4 py-3 text-sm text-on-warning-container">
          Bạn đang mở bằng Safari. Làm xong 4 bước rồi mở icon ChiaLẹ trên Home — đừng mở lại bằng tab Safari.
        </p>
      ) : (
        <p className="mt-4 rounded-2xl bg-surface-low px-4 py-3 text-sm text-on-surface-variant">
          Hướng dẫn này dành cho iPhone/iPad. Nếu bạn đang dùng Android hoặc máy tính, cài app từ banner khi trình
          duyệt hiện nút Cài.
        </p>
      )}

      <div className="mt-6">
        <IosInstallSteps />
      </div>

      <div className="mt-6 rounded-2xl bg-surface-lowest px-4 py-4 ring-1 ring-outline-variant/70">
        <h2 className="font-display text-base font-semibold text-on-surface">Sau khi thêm ra Home</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-on-surface-variant">
          <li>Mở icon ChiaLẹ trên Màn hình chính.</li>
          <li>Đăng nhập như bình thường.</li>
          <li>
            Bấm <span className="font-semibold text-on-surface">Bật thông báo</span> khi app hỏi, hoặc vào Hồ sơ → Nhắc
            nợ → Gửi thông báo thử.
          </li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to={routes.notifications}
            className="inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
          >
            Về hộp thư thông báo
          </Link>
          <Link
            to={routes.landing}
            className="inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold text-primary ring-1 ring-outline-variant"
          >
            Về trang chủ
          </Link>
        </div>
      </div>
    </div>
    </div>
  )
}
