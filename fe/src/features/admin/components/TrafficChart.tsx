import type { AdminTrafficDay } from '../model/types'

export function TrafficChart({
  traffic,
  compact = false,
}: {
  traffic: AdminTrafficDay[]
  compact?: boolean
}) {
  const max = Math.max(1, ...traffic.map((d) => Math.max(d.visitors, d.expenses)))
  const peakVisitors = Math.max(0, ...traffic.map((d) => d.visitors))

  return (
    <section className="rounded-xl bg-surface-lowest p-4 ring-1 ring-outline-variant/60 min-[900px]:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-on-surface min-[900px]:text-base">
            {compact ? 'Lưu lượng 7 ngày qua' : 'Lưu lượng truy cập & tạo khoản chia (7 ngày qua)'}
          </h2>
          {!compact ? (
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Cao nhất cuối tuần · {peakVisitors.toLocaleString('vi-VN')} lượt truy cập
            </p>
          ) : null}
        </div>
        {!compact ? (
          <ul className="hidden items-center gap-4 text-[11px] text-on-surface-variant min-[900px]:flex">
            <li className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" />
              Người dùng truy cập
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-secondary-container" />
              Khoản chia mới
            </li>
          </ul>
        ) : null}
      </div>
      <div className="mt-4 flex h-36 items-end gap-2 min-[900px]:h-44 min-[900px]:gap-4">
        {traffic.map((day) => (
          <div key={day.date} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
            <div className="flex h-28 w-full items-end justify-center gap-0.5 min-[900px]:h-36 min-[900px]:gap-1">
              <span
                className="w-[42%] max-w-5 rounded-t-sm bg-primary min-[900px]:max-w-6"
                style={{ height: `${Math.max(6, (day.visitors / max) * 100)}%` }}
                title={`${day.visitors} người dùng`}
              />
              <span
                className="w-[42%] max-w-5 rounded-t-sm bg-secondary-container min-[900px]:max-w-6"
                style={{ height: `${Math.max(6, (day.expenses / max) * 100)}%` }}
                title={`${day.expenses} khoản chia`}
              />
            </div>
            <span className="font-mono text-[10px] text-on-surface-variant min-[900px]:text-[11px]">
              {day.label}
              {!compact && day.visitors > 0 ? (
                <span className="hidden min-[900px]:inline"> ({day.visitors.toLocaleString('vi-VN')})</span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}
