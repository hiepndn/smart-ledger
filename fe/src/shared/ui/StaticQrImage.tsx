import { useEffect, useState } from 'react'

import { cropQrFromImageUrl } from '@/shared/lib/crop-qr-image'

/** Large, scan-friendly preview for uploaded bank QR screenshots. */
export function StaticQrImage({
  src,
  alt,
  caption,
}: {
  src: string
  alt: string
  caption?: string
}) {
  const [displaySrc, setDisplaySrc] = useState(src)
  const [cropped, setCropped] = useState(false)

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    setDisplaySrc(src)
    setCropped(false)

    void cropQrFromImageUrl(src)
      .then((url) => {
        if (cancelled || !url) return
        objectUrl = url
        setDisplaySrc(url)
        setCropped(true)
      })
      .catch(() => {})

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <div
        className={`flex w-full items-center justify-center overflow-hidden rounded-2xl bg-white p-3 ring-1 ring-outline-variant/50 ${
          cropped ? 'aspect-square max-w-[min(100%,420px)]' : ''
        }`}
      >
        <img
          src={displaySrc}
          alt={alt}
          className={
            cropped
              ? 'size-full object-contain'
              : 'max-h-[min(72dvh,640px)] w-full object-contain'
          }
        />
      </div>
      {caption ? <p className="text-center text-[11px] text-on-surface-variant">{caption}</p> : null}
    </div>
  )
}
