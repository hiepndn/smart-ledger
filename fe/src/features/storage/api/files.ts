import { ApiError, apiClient, apiFetch } from '@/shared/api/client'

import type { StorageCategory, StorageFileDTO } from '../model/types'

export function listGroupFiles(
  groupId: string,
  params?: { category?: StorageCategory; sessionId?: string },
) {
  const q = new URLSearchParams()
  if (params?.category) q.set('category', params.category)
  if (params?.sessionId) q.set('sessionId', params.sessionId)
  const suffix = q.size ? `?${q.toString()}` : ''
  return apiClient<{ files: StorageFileDTO[] }>(`/api/v1/groups/${groupId}/files${suffix}`)
}

export async function uploadGroupFile(
  groupId: string,
  file: File,
  opts: { category: StorageCategory; sessionId?: string | null },
) {
  const form = new FormData()
  form.append('file', file)
  form.append('category', opts.category)
  if (opts.sessionId) form.append('sessionId', opts.sessionId)

  const response = await apiFetch(`/api/v1/groups/${groupId}/files`, {
    method: 'POST',
    body: form,
  })
  if (!response.ok) {
    let message = response.statusText
    try {
      const data = (await response.json()) as { error?: string }
      if (data.error) message = data.error
    } catch {
      // ignore
    }
    throw new ApiError(message, response.status)
  }
  return (await response.json()) as StorageFileDTO
}

export function deleteGroupFile(groupId: string, fileId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}/files/${fileId}`, { method: 'DELETE' })
}
