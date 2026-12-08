/** Format integer VND as Vietnamese currency string. */
export function formatVnd(amount: number | bigint): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(amount))
}

/** `595.000đ` — matches product copy (no currency symbol space). */
export function formatDong(amount: number | bigint): string {
  const abs = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(
    Math.abs(Number(amount)),
  )
  return `${abs}đ`
}

export function formatSignedDong(amount: number | bigint): string {
  const value = Number(amount)
  if (value > 0) return `+${formatDong(value)}`
  if (value < 0) return `-${formatDong(value)}`
  return formatDong(0)
}

/** Parse user input into integer VND. Returns null if invalid. */
export function parseVndInput(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return null
  const value = Number(digits)
  if (!Number.isSafeInteger(value)) return null
  return value
}

/** Format a digit string as `600.000` while typing. */
export function formatDongInput(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return ''
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Number(digits))
}

export function formatDayMonth(iso: string) {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

export function sessionHeading(title: string, iso: string) {
  return `${title} • ${formatDayMonth(iso)}`
}
