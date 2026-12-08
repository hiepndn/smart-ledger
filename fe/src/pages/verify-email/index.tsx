import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { verifyEmail } from '@/features/auth/api/session'
import { AuthSimpleShell } from '@/features/auth/components/AuthSimpleShell'
import { ApiError } from '@/shared/api/client'
import { routes } from '@/shared/config/routes'

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>(token ? 'loading' : 'error')
  const [message, setMessage] = useState(
    token ? 'Đang xác thực email…' : 'Link xác thực thiếu hoặc không hợp lệ.',
  )

  useEffect(() => {
    if (!token) return
    let cancelled = false
    verifyEmail({ token })
      .then((res) => {
        if (cancelled) return
        setStatus('ok')
        setMessage(res.message)
      })
      .catch((error) => {
        if (cancelled) return
        setStatus('error')
        setMessage(error instanceof ApiError ? error.message : 'Không xác thực được email.')
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <AuthSimpleShell title="Xác thực email" description="Hoàn tất bước xác nhận địa chỉ email của bạn.">
      <div className="space-y-4">
        <p
          className={
            status === 'ok'
              ? 'rounded-lg bg-success-container px-3 py-2 text-xs text-on-success-container'
              : status === 'error'
                ? 'rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container'
                : 'text-sm text-on-surface-variant'
          }
        >
          {message}
        </p>
        <Link to={routes.login} className="text-sm font-medium text-primary hover:underline">
          Về đăng nhập
        </Link>
        {status === 'ok' ? (
          <p className="text-xs text-on-surface-variant">
            Hoặc mở{' '}
            <Link to={routes.home} className="font-medium text-primary hover:underline">
              trang chủ
            </Link>{' '}
            nếu bạn đã đăng nhập.
          </p>
        ) : null}
      </div>
    </AuthSimpleShell>
  )
}
