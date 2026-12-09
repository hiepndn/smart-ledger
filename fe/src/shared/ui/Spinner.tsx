export function Spinner({ className = 'size-4' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function SpinnerLabel({
  loading,
  label,
  loadingLabel,
}: {
  loading?: boolean
  label: string
  loadingLabel?: string
}) {
  if (!loading) return <>{label}</>
  return (
    <span className="inline-flex items-center justify-center gap-1.5">
      <Spinner className="size-3.5" />
      {loadingLabel ?? label}
    </span>
  )
}
