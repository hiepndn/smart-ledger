import jsQR from 'jsqr'

/** Crop a remote/local QR screenshot tightly around the detected code. Returns object URL or null. */
export async function cropQrFromImageUrl(src: string): Promise<string | null> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  if (canvas.width < 8 || canvas.height < 8) return null

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0)

  let image: ImageData
  try {
    image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  } catch {
    // Cross-origin without CORS — cannot crop.
    return null
  }

  const code = jsQR(image.data, image.width, image.height, {
    inversionAttempts: 'attemptBoth',
  })
  if (!code) return null

  const xs = [
    code.location.topLeftCorner.x,
    code.location.topRightCorner.x,
    code.location.bottomLeftCorner.x,
    code.location.bottomRightCorner.x,
  ]
  const ys = [
    code.location.topLeftCorner.y,
    code.location.topRightCorner.y,
    code.location.bottomLeftCorner.y,
    code.location.bottomRightCorner.y,
  ]
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const size = Math.max(maxX - minX, maxY - minY)
  if (size < 24) return null

  // Keep VietQR / NAPAS logos under the code.
  const padX = size * 0.16
  const padTop = size * 0.16
  const padBottom = size * 0.42
  const left = Math.max(0, Math.floor(minX - padX))
  const top = Math.max(0, Math.floor(minY - padTop))
  const right = Math.min(canvas.width, Math.ceil(maxX + padX))
  const bottom = Math.min(canvas.height, Math.ceil(maxY + padBottom))
  const w = right - left
  const h = bottom - top
  if (w < 24 || h < 24) return null

  const out = document.createElement('canvas')
  const scale = Math.max(1, Math.ceil(640 / Math.max(w, h)))
  out.width = Math.round(w * scale)
  out.height = Math.round(h * scale)
  const octx = out.getContext('2d')
  if (!octx) return null
  octx.imageSmoothingEnabled = false
  octx.drawImage(canvas, left, top, w, h, 0, 0, out.width, out.height)

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'))
  if (!blob) return null
  return URL.createObjectURL(blob)
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Không tải được ảnh QR'))
    img.src = src
  })
}
