import { useEffect, useRef, useState } from 'react'

import { Spinner } from './Spinner'

const THRESHOLD = 72
const MAX_PULL = 120

function isScrollable(el: HTMLElement) {
  const style = getComputedStyle(el)
  const overflow = style.overflowY
  if (overflow !== 'auto' && overflow !== 'scroll' && overflow !== 'overlay') return false
  return el.scrollHeight > el.clientHeight + 1
}

function canPullFrom(target: EventTarget | null) {
  if (document.querySelector('[aria-modal="true"]')) return false
  if (document.activeElement instanceof HTMLElement) {
    const tag = document.activeElement.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return false
    if (document.activeElement.isContentEditable) return false
  }

  let el = target instanceof HTMLElement ? target : null
  while (el) {
    if (isScrollable(el) && el.scrollTop > 1) return false
    el = el.parentElement
  }
  return window.scrollY <= 1 && document.documentElement.scrollTop <= 1
}

export function PullToRefresh({
  onRefresh,
  disabled = false,
}: {
  onRefresh: () => Promise<void>
  disabled?: boolean
}) {
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const startY = useRef(0)
  const tracking = useRef(false)
  const pullRef = useRef(0)
  const refreshingRef = useRef(false)
  const onRefreshRef = useRef(onRefresh)
  const disabledRef = useRef(disabled)

  onRefreshRef.current = onRefresh
  disabledRef.current = disabled
  pullRef.current = pull
  refreshingRef.current = refreshing

  useEffect(() => {
    if (disabled) {
      tracking.current = false
      setPull(0)
    }
  }, [disabled])

  useEffect(() => {
    function onStart(event: TouchEvent) {
      if (disabledRef.current || refreshingRef.current) return
      if (event.touches.length !== 1) return
      if (!canPullFrom(event.target)) return
      tracking.current = true
      startY.current = event.touches[0].clientY
    }

    function onMove(event: TouchEvent) {
      if (!tracking.current || refreshingRef.current) return
      const touch = event.touches[0]
      if (!touch) return
      const dy = touch.clientY - startY.current
      if (dy <= 0) {
        if (pullRef.current !== 0) setPull(0)
        return
      }
      if (!canPullFrom(event.target) && pullRef.current === 0) {
        tracking.current = false
        return
      }
      const next = Math.min(MAX_PULL, dy * 0.42)
      if (next > 8) event.preventDefault()
      setPull(next)
    }

    function onEnd() {
      if (!tracking.current) return
      tracking.current = false
      const distance = pullRef.current
      if (distance < THRESHOLD || refreshingRef.current) {
        setPull(0)
        return
      }
      setRefreshing(true)
      setPull(THRESHOLD)
      void onRefreshRef
        .current()
        .catch(() => {})
        .finally(() => {
          setRefreshing(false)
          setPull(0)
        })
    }

    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', onEnd)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  const visible = pull > 6 || refreshing
  const armed = pull >= THRESHOLD || refreshing
  const label = refreshing ? 'Đang tải lại…' : armed ? 'Thả để tải lại' : 'Kéo xuống để tải lại'

  if (!visible) return null

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[45] flex justify-center"
      style={{
        top: `calc(env(safe-area-inset-top, 0px) + ${Math.max(8, pull * 0.35)}px)`,
      }}
      aria-live="polite"
      aria-busy={refreshing || undefined}
    >
      <div className="flex items-center gap-2 rounded-full bg-surface-lowest px-3.5 py-1.5 text-primary shadow-[0_8px_24px_rgb(27_28_26/0.12)] ring-1 ring-outline-variant/70">
        {refreshing || armed ? (
          <Spinner className="size-3.5" />
        ) : (
          <PullArrow progress={pull / THRESHOLD} />
        )}
        <span className="text-[12px] font-semibold tracking-tight">{label}</span>
      </div>
    </div>
  )
}

function PullArrow({ progress }: { progress: number }) {
  const rotate = Math.min(180, progress * 180)
  return (
    <svg
      className="size-3.5"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <path
        d="M12 5v14M6 13l6 6 6-6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
