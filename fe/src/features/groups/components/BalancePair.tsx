import type { ReactNode } from 'react'

import { formatDong, formatSignedDong } from '@/shared/lib/money'

export function BalancePair({
  receiveMinor,
  payMinor,
  joinSlot,
}: {
  receiveMinor: number
  payMinor: number
  joinSlot?: ReactNode
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 min-[900px]:hidden">
        <article className="rounded-2xl bg-surface-lowest px-3.5 py-3 shadow-card ring-1 ring-outline-variant/70">
          <p className="text-xs leading-4 text-on-surface-variant">Bạn cần nhận lại</p>
          <p className="font-mono mt-1.5 text-[22px] leading-7 font-bold tracking-[-0.2px] text-success">
            {formatSignedDong(receiveMinor)}
          </p>
        </article>
        <article className="rounded-2xl bg-surface-lowest px-3.5 py-3 shadow-card ring-1 ring-outline-variant/70">
          <p className="text-xs leading-4 text-on-surface-variant">Bạn cần chuyển</p>
          <p className="font-mono mt-1.5 text-[22px] leading-7 font-bold tracking-[-0.2px] text-secondary">
            {formatDong(payMinor)}
          </p>
        </article>
      </div>

      <div className="hidden min-[900px]:grid min-[900px]:grid-cols-3 min-[900px]:gap-4">
        <article className="rounded-2xl bg-surface-lowest px-5 py-4 shadow-card ring-1 ring-outline-variant/70">
          <p className="text-sm text-on-surface-variant">Tổng tiền bạn cần nhận lại</p>
          <p className="font-mono mt-3 text-[22px] leading-7 font-bold tracking-[-0.2px] text-success">
            {formatSignedDong(receiveMinor)}
          </p>
        </article>
        <article className="rounded-2xl bg-surface-lowest px-5 py-4 shadow-card ring-1 ring-outline-variant/70">
          <p className="text-sm text-on-surface-variant">Tổng tiền bạn cần chuyển</p>
          <p className="font-mono mt-3 text-[22px] leading-7 font-bold tracking-[-0.2px] text-secondary">
            {formatDong(payMinor)}
          </p>
        </article>
        {joinSlot}
      </div>
    </>
  )
}
