import { useEffect, useState } from 'react'

export type VisualViewportBox = {
  top: number
  left: number
  width: number
  height: number
}

function readViewportBox(): VisualViewportBox {
  const vv = window.visualViewport
  if (!vv) {
    return { top: 0, left: 0, width: window.innerWidth, height: window.innerHeight }
  }
  return {
    top: vv.offsetTop,
    left: vv.offsetLeft,
    width: vv.width,
    height: vv.height,
  }
}

function subscribeViewport(update: () => void) {
  const vv = window.visualViewport
  update()
  vv?.addEventListener('resize', update)
  vv?.addEventListener('scroll', update)
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', update)
  return () => {
    vv?.removeEventListener('resize', update)
    vv?.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
    window.removeEventListener('orientationchange', update)
  }
}

/** Visible viewport box — use for fixed sheets so iOS keyboard does not cover them. */
export function useVisualViewportBox() {
  const [box, setBox] = useState<VisualViewportBox>(() =>
    typeof window === 'undefined' ? { top: 0, left: 0, width: 0, height: 0 } : readViewportBox(),
  )

  useEffect(() => subscribeViewport(() => setBox(readViewportBox())), [])

  return box
}

/** Soft-keyboard overlap in CSS px (visualViewport). 0 when closed / desktop. */
export function useKeyboardInset() {
  const [inset, setInset] = useState(0)

  useEffect(() => {
    return subscribeViewport(() => {
      const vv = window.visualViewport
      if (!vv) {
        setInset(0)
        return
      }
      const next = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      setInset(next > 48 ? next : 0)
    })
  }, [])

  return inset
}
