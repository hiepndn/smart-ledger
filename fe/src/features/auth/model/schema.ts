import { z } from 'zod'

const username = z
  .string()
  .trim()
  .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
  .max(24, 'Tên đăng nhập tối đa 24 ký tự')
  .regex(/^[a-zA-Z0-9._]+$/, 'Chỉ dùng chữ, số, dấu chấm hoặc gạch dưới')

const email = z.string().trim().email('Email không hợp lệ')

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Nhập email hoặc tên đăng nhập')
    .refine((value) => email.safeParse(value).success || username.safeParse(value).success, {
      message: 'Email hoặc tên đăng nhập không hợp lệ',
    }),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
})

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nhập tên hiển thị'),
  email,
  username,
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
})

export const forgotPasswordSchema = z.object({
  email,
})

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
    confirmPassword: z.string().min(8, 'Nhập lại mật khẩu'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Mật khẩu không khớp',
    path: ['confirmPassword'],
  })
