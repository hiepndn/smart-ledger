export type StorageCategory = 'RECEIPT' | 'TRANSFER_PROOF' | 'MISC'

export type StorageFileDTO = {
  id: string
  groupId: string
  sessionId: string | null
  uploadedById: string
  folder: 'QR' | 'OTHER'
  category: StorageCategory
  mimeType: string
  sizeBytes: number
  url: string | null
  createdAt: string
}

export const storageCategoryLabel: Record<StorageCategory, string> = {
  RECEIPT: 'Hóa đơn',
  TRANSFER_PROOF: 'Bill CK',
  MISC: 'Tệp khác',
}
