import { formatDeltaPct, formatInt, formatValueShort } from '../lib/format'
import type { AdminOverview } from '../model/types'

export function KpiGrid({ data, compact = false }: { data: AdminOverview; compact?: boolean }) {
  if (compact) {
    return (
      <div className="grid grid-cols-2 gap-2.5">
        <KpiCard
          label="Người dùng hôm nay"
          value={formatInt(data.dau)}
          hint={formatDeltaPct(data.dauDeltaPct)}
          hintTone="success"
        />
        <KpiCard
          label="Khoản chi hôm nay"
          value={formatInt(data.expenseCountToday)}
          hint={`${formatValueShort(data.optimizedValueToday)} VND`}
        />
      </div>
    )
  }

  const dauHint = formatDeltaPct(data.dauDeltaPct)
  const groupsHint = formatDeltaPct(data.activeGroupsDeltaPct)

  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <KpiCard
        label="Người dùng hôm nay (DAU)"
        value={formatInt(data.dau)}
        hint={dauHint}
        hintTone={data.dauDeltaPct != null && data.dauDeltaPct >= 0 ? 'success' : 'warning'}
      />
      <KpiCard
        label="Đang trực tuyến"
        value={formatInt(data.online)}
        hint="Ổn định"
        hintTone="success"
      />
      <KpiCard
        label="Nhóm hoạt động (7 ngày)"
        value={formatInt(data.activeGroups7d)}
        hint={groupsHint}
        hintTone={data.activeGroupsDeltaPct != null && data.activeGroupsDeltaPct >= 0 ? 'success' : 'warning'}
      />
      <KpiCard
        label="Giá trị tối ưu hôm nay"
        value={formatValueShort(data.optimizedValueToday)}
        hint="VND"
      />
    </div>
  )
}

function KpiCard({
  label,
  value,
  hint,
  hintTone,
}: {
  label: string
  value: string
  hint?: string | null
  hintTone?: 'success' | 'warning'
}) {
  return (
    <article className="rounded-xl bg-surface-lowest px-3.5 py-3 ring-1 ring-outline-variant/60 min-[900px]:px-4 min-[900px]:py-4">
      <p className="text-[11px] leading-4 text-on-surface-variant min-[900px]:text-xs">{label}</p>
      <p className="mt-1 font-mono text-[22px] leading-7 font-bold tracking-tight text-on-surface min-[900px]:text-[26px]">
        {value}
      </p>
      {hint ? (
        <p
          className={`mt-1 text-[11px] font-medium ${
            hintTone === 'success'
              ? 'text-success'
              : hintTone === 'warning'
                ? 'text-warning'
                : 'text-on-surface-variant'
          }`}
        >
          {hint}
        </p>
      ) : null}
    </article>
  )
}
