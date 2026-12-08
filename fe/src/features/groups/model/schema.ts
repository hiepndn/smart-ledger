import { z } from 'zod'

export const roundingUnits = [100, 500, 1000, 5000] as const

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Tên nhóm tối thiểu 2 ký tự').max(80, 'Tên nhóm tối đa 80 ký tự'),
  roundingUnit: z.union([z.literal(100), z.literal(500), z.literal(1000), z.literal(5000)]),
})
