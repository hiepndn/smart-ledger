import step1 from '@/assets/step_for_ios/step1.jfif'
import step2 from '@/assets/step_for_ios/step2.jfif'
import step3 from '@/assets/step_for_ios/step3.jfif'
import step4 from '@/assets/step_for_ios/step4.jfif'

const STEPS = [
  {
    n: 1,
    title: 'Mở ChiaLẹ bằng Safari',
    body: 'Vào chiale.vercel.app trên Safari (không dùng Chrome). Ở thanh dưới, bấm biểu tượng menu rồi chọn Chia sẻ như mũi tên trên ảnh.',
    image: step1,
    alt: 'Bước 1: mở menu Safari rồi chọn Chia sẻ',
  },
  {
    n: 2,
    title: 'Bấm Chia sẻ',
    body: 'Trong menu vừa mở, chọn dòng Chia sẻ (ô vuông có mũi tên lên) để mở bảng thao tác của iPhone.',
    image: step2,
    alt: 'Bước 2: chọn Chia sẻ trong menu Safari',
  },
  {
    n: 3,
    title: 'Thêm vào Màn hình chính',
    body: 'Vuốt xuống bảng thao tác nếu cần, rồi chọn Thêm vào Màn hình chính.',
    image: step3,
    alt: 'Bước 3: chọn Thêm vào Màn hình chính',
  },
  {
    n: 4,
    title: 'Bấm Thêm',
    body: 'Giữ tên ChiaLẹ, bật Mở dưới dạng ứng dụng web nếu có, rồi bấm Thêm góc trên phải. Sau đó mở icon trên Home và bật thông báo trong app.',
    image: step4,
    alt: 'Bước 4: bấm Thêm để hoàn tất',
  },
] as const

export function IosInstallSteps() {
  return (
    <ol className="space-y-6">
      {STEPS.map((step) => (
        <li key={step.n} className="overflow-hidden rounded-2xl bg-surface-lowest ring-1 ring-outline-variant/70">
          <div className="flex items-start gap-3 px-4 pt-4 pb-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary">
              {step.n}
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-on-surface">{step.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">{step.body}</p>
            </div>
          </div>
          <img
            src={step.image}
            alt={step.alt}
            className="block w-full border-t border-outline-variant/50 object-cover object-top"
            loading={step.n === 1 ? 'eager' : 'lazy'}
          />
        </li>
      ))}
    </ol>
  )
}
