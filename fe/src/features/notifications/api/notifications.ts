import { apiClient } from '@/shared/api/client'

import type { NotificationDTO } from '../model/types'

export function listNotifications() {
  return apiClient<{ notifications: NotificationDTO[]; unreadCount: number }>(
    '/api/v1/notifications',
  )
}

export function fetchUnreadCount() {
  return apiClient<{ unreadCount: number }>('/api/v1/notifications/unread-count')
}

export function markNotificationRead(id: string) {
  return apiClient<{ message: string }>(`/api/v1/notifications/${id}/read`, { method: 'POST' })
}

export function markAllNotificationsRead() {
  return apiClient<{ updated: number }>('/api/v1/notifications/read-all', { method: 'POST' })
}

export function fetchVapidPublicKey() {
  return apiClient<{ publicKey: string }>('/api/v1/push/vapid-public-key')
}

export function subscribePush(body: { endpoint: string; p256dh: string; auth: string }) {
  return apiClient<{ message: string }>('/api/v1/push/subscribe', { method: 'POST', body })
}

export function unsubscribePush(endpoint: string) {
  return apiClient<{ message: string }>('/api/v1/push/unsubscribe', {
    method: 'POST',
    body: { endpoint },
  })
}

export type PushTestResult = {
  subscriptions: number
  delivered: number
  gone: number
  failed: number
  errors?: string[]
}

export function testWebPush() {
  return apiClient<PushTestResult>('/api/v1/push/test', { method: 'POST' })
}
