import type { SessionStatus } from '@/features/sessions/api/sessions'

export const SESSION_STATUS_OPTIONS: { value: SessionStatus; label: string }[] = [
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'SETTLING', label: 'Đang chốt' },
  { value: 'ARCHIVED', label: 'Đã lưu trữ' },
]

export function sessionStatusLabel(status: SessionStatus) {
  return SESSION_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status
}

export function sessionStatusClass(status: SessionStatus) {
  if (status === 'OPEN') return 'bg-surface-variant text-primary'
  if (status === 'SETTLING') return 'bg-warning-container text-on-warning-container'
  return 'bg-success-container text-on-success-container'
}
