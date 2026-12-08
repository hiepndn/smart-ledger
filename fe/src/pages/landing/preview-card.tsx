function money(amount: number) {
  return `${new Intl.NumberFormat('vi-VN').format(amount)}đ`
}

const transfers = [
  { from: 'Tuấn Kiệt', to: 'Minh Anh', amount: 245_000, status: 'done' as const },
  { from: 'Hải Đăng', to: 'Bảo Lan', amount: 185_000, status: 'pending' as const },
  { from: 'Thu Hà', to: 'Bảo Lan', amount: 140_000, status: 'pending' as const },
]

export function PreviewCard() {
  return (
    <article className="rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 lg:p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-display text-[15px] font-semibold text-on-surface lg:text-base">
            <span className="lg:hidden">Nhóm Lẩu tối thứ 6</span>
            <span className="hidden lg:inline">Lẩu tối thứ 6 • Hôm nay 03/12</span>
          </p>
          <p className="mt-0.5 text-xs text-on-surface-variant lg:text-[13px]">
            <span className="lg:hidden">Hôm nay • 03/12 • 6 thành viên</span>
            <span className="hidden lg:inline">6 thành viên • 3 khoản chi • Tổng 1.480.000đ</span>
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-success-container px-2.5 py-1 font-mono text-[11px] font-semibold text-on-success-container">
          Gom 8 → 3 lệnh
        </span>
      </header>

      <dl className="mt-4 hidden grid-cols-3 gap-2 lg:grid">
        <Stat label="Tiền cần trả" value={money(255_000)} />
        <Stat label="Ứng trước" value={money(500_000)} />
        <Stat label="Nhận lại ròng" value={`+${money(245_000)}`} emphasize />
      </dl>

      <ul className="mt-3 divide-y divide-outline-variant/60 lg:mt-4">
        {transfers.map((row) => (
          <li key={`${row.from}-${row.to}`} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <p className="min-w-0 flex-1 truncate text-sm text-on-surface">
              {row.from} <span className="text-on-surface-variant">→</span> {row.to}
            </p>
            <p className="font-mono text-sm font-semibold tabular-nums text-on-surface">{money(row.amount)}</p>
            {row.status === 'done' ? (
              <span className="rounded-full bg-success-container px-2 py-0.5 text-[11px] font-medium text-on-success-container">
                Đã chuyển
              </span>
            ) : (
              <span className="rounded-full bg-warning-container px-2 py-0.5 text-[11px] font-medium text-on-warning-container">
                Chờ chuyển
              </span>
            )}
          </li>
        ))}
      </ul>
    </article>
  )
}

function Stat({
  label,
  value,
  emphasize = false,
}: {
  label: string
  value: string
  emphasize?: boolean
}) {
  return (
    <div className="rounded-xl bg-surface-low px-3 py-2.5">
      <dt className="text-[11px] text-on-surface-variant">{label}</dt>
      <dd
        className={`mt-1 font-mono text-lg font-bold tabular-nums tracking-tight ${
          emphasize ? 'text-success' : 'text-on-surface'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}
