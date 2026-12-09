import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { resetPassword } from '@/features/auth/api/session'
import { AuthSimpleShell } from '@/features/auth/components/AuthSimpleShell'
import { resetPasswordSchema } from '@/features/auth/model/schema'
import { ApiError } from '@/shared/api/client'
import { routes } from '@/shared/config/routes'
import { Button } from '@/shared/ui/Button'
import { TextField } from '@/shared/ui/TextField'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(
    token ? null : 'Link đặt lại mật khẩu thiếu hoặc không hợp lệ.',
  )
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!token) return
    setFormError(null)
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword })
    if (!parsed.success) {
      const next: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '')
        if (key && !next[key]) next[key] = issue.message
      }
      setFieldErrors(next)
      return
    }
    setFieldErrors({})
    setSubmitting(true)
    try {
      await resetPassword({ token, password: parsed.data.password })
      navigate(`${routes.login}?reset=1`, { replace: true })
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : 'Không đặt lại được mật khẩu.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthSimpleShell
      title="Đặt lại mật khẩu"
      description="Chọn mật khẩu mới (tối thiểu 8 ký tự) rồi đăng nhập lại."
    >
      <form className="space-y-4" onSubmit={(e) => void onSubmit(e)} noValidate>
        <TextField
          label="Mật khẩu mới"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          disabled={!token}
        />
        <TextField
          label="Nhập lại mật khẩu"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
          disabled={!token}
        />
        {formError ? (
          <p className="rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={submitting} disabled={!token}>
          {submitting ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
        </Button>
        <p className="text-center text-xs text-on-surface-variant">
          <Link to={routes.login} className="font-medium text-primary hover:underline">
            Về đăng nhập
          </Link>
        </p>
      </form>
    </AuthSimpleShell>
  )
}
