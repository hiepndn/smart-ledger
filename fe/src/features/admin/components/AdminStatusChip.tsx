const styles = {
  active: {
    label: 'Hoạt động',
    className: 'bg-success-container text-on-success-container',
  },
  warning: {
    label: 'Cảnh báo',
    className: 'bg-warning-container text-on-warning-container',
  },
  locked: {
    label: 'Tạm khóa',
    className: 'bg-error-container text-on-error-container',
  },
} as const

export function AdminStatusChip({ status }: { status: keyof typeof styles }) {
  const item = styles[status]
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap ${item.className}`}
    >
      {item.label}
    </span>
  )
}
