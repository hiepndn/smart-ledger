import type { GroupStatus } from '../model/types'

const copy: Record<GroupStatus, { label: string; className: string }> = {
  pending_review: {
    label: 'Chờ đối soát',
    className: 'bg-warning-container text-on-warning-container',
  },
  open: {
    label: 'Đang mở',
    className: 'bg-surface-variant text-primary',
  },
  closed: {
    label: 'Đã chốt hết',
    className: 'bg-success-container text-on-success-container',
  },
}

export function StatusChip({ status }: { status: GroupStatus }) {
  const item = copy[status]
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap ${item.className}`}
    >
      {item.label}
    </span>
  )
}
