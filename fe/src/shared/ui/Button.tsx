import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Spinner } from './Spinner'

type ButtonVariant = 'primary' | 'ghost' | 'plain' | 'outline'
type ButtonSize = 'md' | 'lg'

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-on-primary hover:bg-primary-container active:bg-primary',
  ghost: 'bg-transparent text-primary hover:bg-surface-variant/60',
  plain: 'bg-transparent text-on-surface hover:bg-surface-low',
  outline:
    'bg-surface-lowest text-primary ring-1 ring-inset ring-outline-variant hover:bg-surface-low',
}

const sizes: Record<ButtonSize, string> = {
  md: 'h-10 min-h-10 px-4 text-sm',
  lg: 'h-12 min-h-12 px-6 text-[15px] leading-snug',
}

type CommonProps = {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
  children: ReactNode
  loading?: boolean
}

type ButtonAsButton = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> & {
    to?: undefined
  }

type ButtonAsLink = CommonProps & {
  to: string
  replace?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  loading = false,
  ...rest
}: ButtonAsButton | ButtonAsLink) {
  const classes = [
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-display font-semibold tracking-tight transition-colors duration-100 ease-out',
    variants[variant],
    sizes[size],
    className,
  ].join(' ')

  if ('to' in rest && rest.to) {
    return (
      <Link to={rest.to} replace={rest.replace} className={classes}>
        {children}
      </Link>
    )
  }

  const { disabled, type, ...buttonProps } = rest as ButtonAsButton
  return (
    <button
      {...buttonProps}
      type={type ?? 'button'}
      className={classes}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
    >
      {loading ? <Spinner className={size === 'lg' ? 'size-4' : 'size-3.5'} /> : null}
      {children}
    </button>
  )
}
