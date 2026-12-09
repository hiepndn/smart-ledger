import { formatDong } from '@/shared/lib/money'

import { roundingUnits } from './schema'

export type RoundingUnit = (typeof roundingUnits)[number]

/** Label on chips: "Không" for 1đ, else money format. */
export function roundingUnitLabel(unit: number) {
  if (unit <= 1) return 'Không'
  return formatDong(unit)
}

/** Short help under the rounding picker (create group / group info). */
export function roundingUnitHelp(unit: number) {
  if (unit <= 1) {
    return 'Mỗi người chịu đúng phần tính ra (có thể lẻ đồng). Không ai phải gánh phần dư.'
  }
  return (
    `Phần mỗi người làm tròn xuống ${formatDong(unit)} cho dễ chuyển khoản. ` +
    `Phần lẻ còn lại do người ứng trước khoản đó chịu — họ sẽ thấy phần trong khoản cao hơn người khác một chút.`
  )
}

/** Inline tip when adding an expense while group rounding is on. */
export function roundingExpenseTip(unit: number) {
  if (unit <= 1) return null
  return `Nhóm đang làm tròn ${formatDong(unit)}: phần lẻ dồn vào người ứng trước.`
}
