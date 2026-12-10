import type { OptimizationMode } from '@/features/sessions/api/sessions'

export const DEFAULT_OPTIMIZATION_MODE: OptimizationMode = 'MAX_ONE_PER_PERSON'

export const OPTIMIZATION_MODE_OPTIONS: {
  value: OptimizationMode
  label: string
  hint: string
}[] = [
  {
    value: 'MAX_ONE_PER_PERSON',
    label: 'Mỗi người 1 lệnh',
    hint: 'Mỗi người chỉ chuyển tối đa 1 lần.',
  },
  {
    value: 'ONE_HUB',
    label: 'Gom 1 đầu mối',
    hint: 'Mọi người chuyển qua người nhận nhiều nhất.',
  },
  {
    value: 'MIN_TX',
    label: 'Ít lệnh nhất',
    hint: 'Tối thiểu số lệnh chuyển khoản.',
  },
]

export function optimizationModeLabel(mode?: OptimizationMode | null): string {
  const resolved = mode ?? DEFAULT_OPTIMIZATION_MODE
  return (
    OPTIMIZATION_MODE_OPTIONS.find((opt) => opt.value === resolved)?.label ?? 'Mỗi người 1 lệnh'
  )
}

export function optimizationModeHint(mode?: OptimizationMode | null): string {
  const resolved = mode ?? DEFAULT_OPTIMIZATION_MODE
  return (
    OPTIMIZATION_MODE_OPTIONS.find((opt) => opt.value === resolved)?.hint ??
    'Mỗi người chỉ chuyển tối đa 1 lần.'
  )
}
