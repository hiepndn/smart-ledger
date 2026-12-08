import brandIcon from '@/assets/icons/smart_ledger_icon.png'

export function BrandMark({
  className = '',
  tagline,
}: {
  className?: string
  tagline?: string
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <img
        src={brandIcon}
        alt=""
        width={32}
        height={32}
        className="size-8 shrink-0 rounded-lg"
        decoding="async"
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-lg leading-5 font-bold tracking-tight text-on-surface">
          ChiaLẹ
        </span>
        {tagline ? (
          <span className="mt-0.5 text-[11px] leading-4 text-on-surface-variant">{tagline}</span>
        ) : null}
      </span>
    </span>
  )
}
