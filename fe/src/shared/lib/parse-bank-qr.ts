import jsQR from 'jsqr'

import { parseVietQRPayload } from '@/shared/lib/vietqr'

/** Read VietQR/NAPAS payload from an image File via jsQR. */
export async function parseBankQrFromFile(
  file: File,
): Promise<{ bankBin: string; accountNo: string } | null> {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    return null
  }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const code = jsQR(image.data, image.width, image.height, {
    inversionAttempts: 'dontInvert',
  })
  if (!code?.data) return null
  return parseVietQRPayload(code.data)
}
