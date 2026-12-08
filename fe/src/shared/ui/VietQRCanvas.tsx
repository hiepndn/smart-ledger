import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'

import { buildVietQRPayload, type VietQRInput } from '@/shared/lib/vietqr'

export function VietQRCanvas({
  input,
  size = 240,
  className,
}: {
  input: VietQRInput
  size?: number
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function draw() {
      const canvas = canvasRef.current
      if (!canvas) return
      try {
        const payload = buildVietQRPayload(input)
        await QRCode.toCanvas(canvas, payload, {
          width: size,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#0B1F17', light: '#FFFFFF' },
        })
        if (!cancelled) setError(null)
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tạo được QR')
      }
    }
    void draw()
    return () => {
      cancelled = true
    }
  }, [input.bankBin, input.accountNo, input.amount, input.addInfo, input.accountName, size])

  if (error) {
    return (
      <p className="rounded-xl bg-warning-container px-3 py-2 text-xs text-on-warning-container">
        {error}
      </p>
    )
  }

  return (
    <canvas
      ref={canvasRef}
      data-vietqr-canvas
      width={size}
      height={size}
      className={className ?? 'mx-auto rounded-xl bg-white ring-1 ring-outline-variant/50'}
      aria-label="VietQR chuyển khoản"
    />
  )
}
