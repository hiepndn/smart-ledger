import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'

type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & {
  label: string
  hint?: ReactNode
  error?: string
  leading?: ReactNode
  trailing?: ReactNode
  ref?: Ref<HTMLInputElement>
}

export function TextField({
  label,
  hint,
  error,
  leading,
  trailing,
  id,
  ref,
  ...input
}: TextFieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-[13px] font-medium text-on-surface">
          {label}
        </label>
        {hint}
      </div>
      <div
        className={`flex h-12 items-center gap-2 rounded-lg bg-white px-3 ring-1 ring-inset ${
          error ? 'ring-error' : 'ring-outline-variant'
        } focus-within:ring-2 focus-within:ring-primary has-[:disabled]:bg-surface-high`}
      >
        {leading ? <span className="text-on-surface-variant">{leading}</span> : null}
        <input
          id={inputId}
          ref={ref}
          className="min-w-0 flex-1 bg-transparent text-base text-on-surface outline-none placeholder:text-outline disabled:text-on-surface-variant min-[900px]:text-sm"
          {...input}
        />
        {trailing}
      </div>
      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  )
}
