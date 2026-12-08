export type NotificationDTO = {
  id: string
  type: string
  payload: {
    title?: string
    body?: string
    link?: string
    [key: string]: unknown
  }
  readAt: string | null
  createdAt: string
}

export const debtReminderOptions = [
  { value: 0, label: 'Tắt' },
  { value: 24, label: 'Mỗi ngày' },
  { value: 72, label: 'Mỗi 3 ngày' },
  { value: 168, label: 'Mỗi tuần' },
] as const
