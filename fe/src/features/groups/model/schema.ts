import { z } from 'zod'

/** 1 = không làm tròn phần chia (mặc định). */
export const roundingUnits = [1, 100, 500, 1000, 5000] as const

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Tên nhóm tối thiểu 2 ký tự').max(80, 'Tên nhóm tối đa 80 ký tự'),
  roundingUnit: z.union([
    z.literal(1),
    z.literal(100),
    z.literal(500),
    z.literal(1000),
    z.literal(5000),
  ]),
})
