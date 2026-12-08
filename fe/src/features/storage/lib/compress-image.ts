/** Resize/compress image in-browser (WebP when possible). Target ~200KB, max width 1280. */
export async function compressImage(file: File, maxWidth = 1280, maxBytes = 200_000): Promise<File> {
  if (!file.type.startsWith('image/')) return file

  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxWidth / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const preferWebp = typeof canvas.toBlob === 'function'
  let quality = 0.82
  let blob: Blob | null = null

  for (let i = 0; i < 6; i++) {
    blob = await new Promise<Blob | null>((resolve) => {
      if (preferWebp) {
        canvas.toBlob((b) => resolve(b), 'image/webp', quality)
      } else {
        canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
      }
    })
    if (!blob) break
    if (blob.size <= maxBytes || quality <= 0.45) break
    quality -= 0.12
  }

  if (!blob) return file
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  const base = file.name.replace(/\.[^.]+$/, '') || 'upload'
  return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() })
}
