import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type SelectOption = {
  value: string
  label: string
}

type SelectFieldProps = {
  label: string
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  hint?: ReactNode
  error?: string
  id?: string
  /** Hiện ô tìm trong menu (hữu ích khi danh sách dài, ví dụ ngân hàng). */
  searchable?: boolean
  searchPlaceholder?: string
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder = 'Chọn…',
  disabled,
  hint,
  error,
  id,
  searchable = false,
  searchPlaceholder = 'Tìm…',
}: SelectFieldProps) {
  const autoId = useId()
  const selectId = id ?? autoId
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const selected = options.find((o) => o.value === value)
  const display = selected?.label ?? placeholder

  const filtered = useMemo(() => {
    if (!searchable) return options
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
  }, [options, query, searchable])

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null)
      return
    }
    function place() {
      const btn = btnRef.current
      if (!btn) return
      const searchH = searchable ? 44 : 0
      const menuH = Math.min(filtered.length * 34 + 8 + searchH, 320)
      const rect = btn.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom - 8
      const openUp = spaceBelow < menuH && rect.top > spaceBelow
      const width = Math.min(Math.max(rect.width, 152), window.innerWidth - 16)
      let left = rect.left
      if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8)
      const top = openUp ? rect.top - 4 - menuH : rect.bottom + 4
      setMenuPos({ top, left, width })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, filtered.length, searchable])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus())
    }
    function onPointerDown(event: MouseEvent | TouchEvent) {
      const t = event.target as Node
      if (btnRef.current?.contains(t)) return
      if (menuRef.current?.contains(t)) return
      setOpen(false)
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, searchable])

  function pick(next: string) {
    onChange(next)
    setOpen(false)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={selectId} className="text-[13px] font-medium text-on-surface">
          {label}
        </label>
        {hint}
      </div>
      <button
        ref={btnRef}
        id={selectId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-12 w-full items-center justify-between gap-2 rounded-lg bg-white py-2 pr-3 pl-3 text-left text-base outline-none ring-1 ring-inset disabled:bg-surface-high disabled:text-on-surface-variant min-[900px]:text-sm ${
          error
            ? 'ring-error focus:ring-2 focus:ring-error'
            : open
              ? 'ring-2 ring-primary'
              : 'ring-outline-variant focus:ring-2 focus:ring-primary'
        }`}
      >
        <span className={`min-w-0 truncate ${selected ? 'text-on-surface' : 'text-on-surface-variant'}`}>
          {display}
        </span>
        <ChevronIcon open={open} />
      </button>

      {open && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              style={{ top: menuPos.top, left: menuPos.left, width: menuPos.width }}
              className="fixed z-50 overflow-hidden rounded-lg bg-white shadow-[0_8px_24px_rgb(27_28_26/0.14)] ring-1 ring-outline-variant/80"
            >
              {searchable ? (
                <div className="border-b border-outline-variant/60 p-2">
                  <input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="h-9 w-full rounded-md bg-surface-low px-2.5 text-base text-on-surface outline-none ring-1 ring-outline-variant/70 placeholder:text-on-surface-variant focus:ring-2 focus:ring-primary min-[900px]:text-sm"
                    aria-label={searchPlaceholder}
                  />
                </div>
              ) : null}
              <ul role="listbox" className="max-h-[240px] overflow-auto py-1">
                {filtered.length === 0 ? (
                  <li className="px-2.5 py-2 text-[13px] text-on-surface-variant">Không có kết quả</li>
                ) : (
                  filtered.map((opt) => {
                    const active = opt.value === value
                    return (
                      <li key={opt.value || '__empty'} role="option" aria-selected={active}>
                        <button
                          type="button"
                          onClick={() => pick(opt.value)}
                          className={`flex w-full items-center justify-between gap-3 px-2.5 py-1.5 text-left text-[13px] font-medium ${
                            active
                              ? 'bg-surface-variant text-primary'
                              : 'text-on-surface hover:bg-surface-low'
                          }`}
                        >
                          <span className="min-w-0 truncate">{opt.label}</span>
                          {active ? <span aria-hidden>✓</span> : null}
                        </button>
                      </li>
                    )
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}

      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  )
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={`shrink-0 text-on-surface-variant transition-transform duration-100 ${open ? 'rotate-180' : ''}`}
    >
      <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
