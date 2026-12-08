import { Link } from 'react-router-dom'

export function BackLink({
  to,
  children,
  replace = false,
}: {
  to: string
  children: string
  replace?: boolean
}) {
  return (
    <Link
      to={to}
      replace={replace}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
    >
      <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden>
        <path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {children}
    </Link>
  )
}
