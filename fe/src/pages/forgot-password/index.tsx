import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { forgotPassword } from '@/features/auth/api/session'
import { AuthSimpleShell } from '@/features/auth/components/AuthSimpleShell'
import { forgotPasswordSchema } from '@/features/auth/model/schema'
import { ApiError } from '@/shared/api/client'
import { routes } from '@/shared/config/routes'
import { Button } from '@/shared/ui/Button'
import { TextField } from '@/shared/ui/TextField'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    setDone(null)
    const parsed = forgotPasswordSchema.safeParse({ email })
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Email không hợp lệ')
      return
    }
    setFieldError(null)
    setSubmitting(true)
    try {
      const res = await forgotPassword(parsed.data)
      setDone(res.message)
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Không kết nối được máy chủ.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthSimpleShell
      title="Quên mật khẩu"
      description="Nhập email đã đăng ký. Nếu tài khoản tồn tại, chúng tôi gửi link đặt lại mật khẩu."
    >
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-success-container px-3 py-2 text-xs text-on-success-container">{done}</p>
          <p className="text-xs text-on-surface-variant">
            Kiểm tra hộp thư (và mục Spam) rồi mở link trong email.
          </p>
          <Link to={routes.login} className="text-sm font-medium text-primary hover:underline">
            Về đăng nhập
          </Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => void onSubmit(e)} noValidate>
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError ?? undefined}
          />
          {formError ? (
            <p className="rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
              {formError}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Đang gửi…' : 'Gửi link đặt lại'}
          </Button>
          <p className="text-center text-xs text-on-surface-variant">
            <Link to={routes.login} className="font-medium text-primary hover:underline">
              Quay lại đăng nhập
            </Link>
          </p>
        </form>
      )}
    </AuthSimpleShell>
  )
}
