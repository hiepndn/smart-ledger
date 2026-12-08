export function formatInt(n: number) {
  return new Intl.NumberFormat('vi-VN').format(n)
}

export function formatDeltaPct(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return null
  const sign = n > 0 ? '+' : ''
  return `${sign}${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`
}

export function formatCompactCount(n: number) {
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M`
  }
  if (n >= 10_000) {
    return `${(n / 1_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}k`
  }
  return formatInt(n)
}

export function formatValueShort(n: number) {
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M`
  }
  return formatInt(n)
}
