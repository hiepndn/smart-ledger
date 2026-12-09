import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { ApiError } from '@/shared/api/client'
import { clearSessionCaches } from '@/shared/api/clear-session-cache'
import { login, register } from '@/features/auth/api/session'
import { Button } from '@/shared/ui/Button'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { TextField } from '@/shared/ui/TextField'
import { routes } from '@/shared/config/routes'

import { loginSchema, registerSchema } from '../model/schema'
import type { AuthMode } from '../model/types'

const oauthErrors: Record<string, string> = {
  google_not_configured: 'Chưa cấu hình Google OAuth. Thêm GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET vào be/.env.local rồi restart API.',
  google_denied: 'Bạn đã hủy đăng nhập Google.',
  google_invalid_state: 'Phiên đăng nhập hết hạn. Bấm Google lần nữa.',
  email_in_use: 'Email này đã có tài khoản. Đăng nhập bằng mật khẩu rồi liên kết Google sau.',
  google_failed: 'Không đăng nhập được với Google. Thử lại.',
}

export function AuthCard() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const mode: AuthMode = params.get('mode') === 'register' ? 'register' : 'login'

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const oauthError = params.get('error')
  const resetOk = params.get('reset') === '1'
  const [formError, setFormError] = useState<string | null>(
    oauthError ? (oauthErrors[oauthError] ?? 'Không đăng nhập được với Google. Thử lại.') : null,
  )
  const [formSuccess, setFormSuccess] = useState<string | null>(
    resetOk ? 'Đã đặt lại mật khẩu. Đăng nhập với mật khẩu mới.' : null,
  )
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function setMode(next: AuthMode) {
    const nextParams = new URLSearchParams(params)
    if (next === 'register') nextParams.set('mode', 'register')
    else nextParams.delete('mode')
    setParams(nextParams, { replace: true })
    setFormError(null)
    setFormSuccess(null)
    setFieldErrors({})
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    setFormSuccess(null)

    const parsed =
      mode === 'login'
        ? loginSchema.safeParse({ identifier, password })
        : registerSchema.safeParse({ name, email, username, password })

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
      if (mode === 'login') {
        const data = loginSchema.parse({ identifier, password })
        const me = await login(data)
        clearSessionCaches(queryClient)
        navigate(me.isAdmin ? routes.admin : routes.home)
        return
      } else {
        const data = registerSchema.parse({ name, email, username, password })
        await register(data)
      }
      clearSessionCaches(queryClient)
      navigate(routes.home)
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(error.message)
      } else {
        setFormError('Không kết nối được máy chủ. Thử lại sau.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="rounded-2xl bg-surface-lowest p-4 shadow-card ring-1 ring-outline-variant/70 sm:p-6">
      <div className="grid grid-cols-2 rounded-xl bg-surface-high p-1">
        <TabButton active={mode === 'login'} onClick={() => setMode('login')}>
          Đăng nhập
        </TabButton>
        <TabButton active={mode === 'register'} onClick={() => setMode('register')}>
          Đăng ký
        </TabButton>
      </div>

      <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
        {mode === 'register' ? (
          <>
            <TextField
              label="Tên hiển thị"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name}
            />
            <TextField
              label="Email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <TextField
              label="Tên đăng nhập"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              error={fieldErrors.username}
            />
          </>
        ) : (
          <TextField
            label="Email hoặc tên đăng nhập"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            error={fieldErrors.identifier}
          />
        )}

        <TextField
          label="Mật khẩu"
          type={showPassword ? 'text' : 'password'}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          hint={
            mode === 'login' ? (
              <Link to={routes.forgotPassword} className="text-xs font-medium text-primary hover:underline">
                Quên mật khẩu?
              </Link>
            ) : null
          }
          trailing={
            <button
              type="button"
              className="text-on-surface-variant hover:text-on-surface"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          }
        />

        {formSuccess ? (
          <p className="rounded-lg bg-success-container px-3 py-2 text-xs text-on-success-container">
            {formSuccess}
          </p>
        ) : null}
        {formError ? (
          <p className="rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
            {formError}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {submitting
            ? 'Đang xử lý…'
            : mode === 'login' ? (
                <>
                  <span className="min-[900px]:hidden">Đăng nhập ngay</span>
                  <span className="hidden min-[900px]:inline">Đăng nhập vào ChiaLẹ</span>
                </>
              ) : (
                'Tạo tài khoản'
              )}
        </Button>
      </form>

      <div className="mt-5 mb-3 flex items-center gap-3 text-xs text-on-surface-variant">
        <span className="h-px flex-1 bg-outline-variant" />
        <span className="min-[900px]:hidden">hoặc tiếp tục nhanh với</span>
        <span className="hidden min-[900px]:inline">hoặc</span>
        <span className="h-px flex-1 bg-outline-variant" />
      </div>

      <button
        type="button"
        disabled={submitting || googleBusy}
        onClick={() => {
          setGoogleBusy(true)
          window.location.href = '/auth/google'
        }}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-surface-high px-3 text-sm font-medium text-on-surface transition-colors duration-100 hover:bg-surface-highest disabled:opacity-70"
      >
        {googleBusy ? null : <GoogleIcon />}
        <SpinnerLabel
          loading={googleBusy}
          label="Tiếp tục với Google"
          loadingLabel="Đang chuyển…"
        />
      </button>
    </section>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-10 rounded-lg text-sm font-semibold transition-colors duration-100 ${
        active
          ? 'bg-surface-lowest text-primary shadow-card'
          : 'text-on-surface-variant hover:text-on-surface'
      }`}
    >
      {children}
    </button>
  )
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" aria-hidden>
      <path
        d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="10" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" aria-hidden>
      <path d="M4 4l12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M8.2 8.3A2.2 2.2 0 0 0 10 12.2M12.2 11.4A2.2 2.2 0 0 0 10 7.8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M5.1 6.4C3.4 7.6 2.5 10 2.5 10s2.8 5 7.5 5c1.3 0 2.4-.3 3.4-.8M14.8 13.4c1.5-1 2.7-2.6 3.2-3.4 0 0-2.8-5-7.5-5-.8 0-1.5.1-2.2.3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 18 18" className="size-4" aria-hidden>
      <path
        fill="#4285F4"
        d="M17.6 9.2c0-.6-.1-1.2-.2-1.8H9v3.4h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.6-1.9.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.9 10.7A5.4 5.4 0 0 1 3.6 9c0-.6.1-1.2.3-1.7V5H.9A9 9 0 0 0 0 9c0 1.5.4 2.8.9 4l3-2.3Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.6c1.3 0 2.5.5 3.4 1.3L14.8 2C13.5.8 11.4 0 9 0A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6Z"
      />
    </svg>
  )
}

