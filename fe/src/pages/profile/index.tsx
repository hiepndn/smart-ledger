import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { flushSync } from 'react-dom'
import { Link, useLocation, useOutletContext } from 'react-router-dom'

import type { AppShellContext } from '@/app/layouts/shell-context'
import {
  changePassword,
  fetchMe,
  resendVerification,
  updateProfile,
  uploadPersonalQR,
} from '@/features/auth/api/session'
import { UserChip } from '@/features/auth/components/UserChip'
import {
  debtReminderOptions,
  disableWebPush,
  enableWebPush,
  isPushEnabledOnThisDevice,
  needsIosHomeScreen,
  syncWebPush,
  testWebPush,
  type PushStatus,
} from '@/features/notifications'
import { ApiError } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { VIET_BANKS } from '@/shared/lib/banks'
import { parseBankQrFromFile } from '@/shared/lib/parse-bank-qr'
import { BackLink } from '@/shared/ui/BackLink'
import { BusyOverlay } from '@/shared/ui/BusyOverlay'
import { Button } from '@/shared/ui/Button'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { SelectField } from '@/shared/ui/SelectField'
import { TextField } from '@/shared/ui/TextField'
import { initials } from '@/shared/lib/initials'
import { routes } from '@/shared/config/routes'

type PendingAction =
  | 'resend'
  | 'name'
  | 'qr'
  | 'bank'
  | 'push-on'
  | 'push-test'
  | 'push-off'
  | 'reminder'
  | 'password'

const pendingLabels: Record<PendingAction, string> = {
  resend: 'Đang gửi email xác thực…',
  name: 'Đang lưu tên…',
  qr: 'Đang tải ảnh QR…',
  bank: 'Đang lưu thông tin nhận tiền…',
  'push-on': 'Đang bật thông báo…',
  'push-test': 'Đang gửi thông báo thử…',
  'push-off': 'Đang tắt thông báo…',
  reminder: 'Đang lưu nhắc nợ…',
  password: 'Đang đổi mật khẩu…',
}

export function ProfilePage() {
  const { me, setMe, unreadCount, signOut } = useOutletContext<AppShellContext>()
  const queryClient = useQueryClient()
  const location = useLocation()
  const navState = location.state as { returnTo?: string; returnLabel?: string } | null
  const returnTo = navState?.returnTo || routes.home
  const returnLabel = navState?.returnLabel || 'Nhóm của bạn'
  const focusQr = location.hash === '#qr'
  const qrSectionRef = useRef<HTMLElement>(null)
  const [name, setName] = useState(me.name)
  const [bankBin, setBankBin] = useState(me.bankBin ?? '')
  const [accountNo, setAccountNo] = useState(me.accountNo ?? '')
  const [accountName, setAccountName] = useState(me.accountName ?? '')
  const [reminderHours, setReminderHours] = useState(me.debtReminderIntervalHours ?? 0)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [signingOut, setSigningOut] = useState(false)
  const [bankOpen, setBankOpen] = useState(false)
  const [pushOpen, setPushOpen] = useState(() => !isPushEnabledOnThisDevice())
  const [pushStatus, setPushStatus] = useState<PushStatus | 'loading'>('loading')
  const [reminderOpen, setReminderOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const canChangePassword = me.hasPassword !== false
  const mountedRef = useRef(true)
  const reminderOpRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      reminderOpRef.current += 1
    }
  }, [])

  useEffect(() => {
    if (location.hash === '#qr') {
      qrSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [location.hash])

  function ifMounted(fn: () => void) {
    if (mountedRef.current) fn()
  }

  function begin(action: PendingAction) {
    setError(null)
    setOk(null)
    flushSync(() => setPending(action))
  }

  function end(action: PendingAction) {
    ifMounted(() => setPending((current) => (current === action ? null : current)))
  }

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((next) => {
        if (cancelled || !mountedRef.current) {
          setMe(next)
          return
        }
        setMe(next)
        setName(next.name)
        setBankBin(next.bankBin ?? '')
        setAccountNo(next.accountNo ?? '')
        setAccountName(next.accountName ?? '')
        setReminderHours(next.debtReminderIntervalHours ?? 0)
      })
      .catch(() => {
        // giữ me hiện tại
      })
    return () => {
      cancelled = true
    }
  }, [setMe])

  useEffect(() => {
    let cancelled = false
    void syncWebPush().then((status) => {
      if (cancelled) return
      setPushStatus(status)
      if (status !== 'on') setPushOpen(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function onSaveName(event: FormEvent) {
    event.preventDefault()
    begin('name')
    try {
      const next = await updateProfile({ name })
      setMe(next)
      ifMounted(() => setOk('Đã lưu tên hiển thị.'))
    } catch (err) {
      ifMounted(() => setError(err instanceof ApiError ? err.message : 'Không lưu được.'))
    } finally {
      end('name')
    }
  }

  async function onSaveReminder(hours: number) {
    const op = ++reminderOpRef.current
    setReminderHours(hours)
    begin('reminder')
    try {
      const next = await updateProfile({
        name: me.name,
        debtReminderIntervalHours: hours,
      })
      // Shell context vẫn cập nhật dù đã rời màn.
      setMe(next)
      if (op !== reminderOpRef.current || !mountedRef.current) return

      if (hours === 0) {
        setOk('Đã tắt nhắc nợ.')
        return
      }

      const cycle = hours === 24 ? 'ngày' : hours === 72 ? '3 ngày' : 'tuần'
      try {
        await enableWebPush()
        if (op !== reminderOpRef.current || !mountedRef.current) return
        setOk(`Đã bật nhắc nợ mỗi ${cycle} và thông báo đẩy trên máy này.`)
      } catch (pushErr) {
        if (op !== reminderOpRef.current || !mountedRef.current) return
        setOk(`Đã bật nhắc nợ mỗi ${cycle}.`)
        setError(
          pushErr instanceof Error
            ? `${pushErr.message}. Cho phép thông báo để nhận nhắc khi tắt app.`
            : 'Chưa bật được thông báo đẩy — cho phép quyền để nhận nhắc khi tắt app.',
        )
      }
    } catch (err) {
      if (op !== reminderOpRef.current) return
      ifMounted(() => {
        setReminderHours(me.debtReminderIntervalHours ?? 0)
        setError(err instanceof ApiError ? err.message : 'Không lưu được chu kỳ nhắc nợ.')
      })
    } finally {
      if (op === reminderOpRef.current) end('reminder')
    }
  }

  async function onEnablePush() {
    begin('push-on')
    try {
      if (needsIosHomeScreen()) {
        throw new Error('Thêm ChiaLẹ ra Màn hình chính rồi mở icon Home để bật thông báo')
      }
      const msg = await enableWebPush()
      ifMounted(() => {
        setPushStatus('on')
        setOk(msg)
      })
    } catch (err) {
      ifMounted(() => {
        setError(err instanceof Error ? err.message : 'Không bật được thông báo đẩy.')
        void syncWebPush().then(setPushStatus)
      })
    } finally {
      end('push-on')
    }
  }

  async function onDisablePush() {
    begin('push-off')
    try {
      const msg = await disableWebPush()
      ifMounted(() => {
        setPushStatus('prompt')
        setOk(msg)
      })
    } catch (err) {
      ifMounted(() =>
        setError(err instanceof Error ? err.message : 'Không tắt được thông báo đẩy.'),
      )
    } finally {
      end('push-off')
    }
  }

  async function onTestPush() {
    begin('push-test')
    try {
      const status = await syncWebPush()
      if (status !== 'on') {
        throw new Error('Thiết bị chưa đăng ký được thông báo đẩy')
      }
      const result = await testWebPush()
      if (result.delivered > 0) {
        ifMounted(() => setOk(`Render đã gửi thành công đến ${result.delivered} thiết bị.`))
        return
      }
      const detail = result.errors?.[0]
      throw new Error(
        result.subscriptions === 0
          ? 'Render chưa có đăng ký push của thiết bị này'
          : `Apple từ chối thông báo${detail ? `: ${detail}` : ''}`,
      )
    } catch (err) {
      ifMounted(() => setError(err instanceof Error ? err.message : 'Không kiểm tra được thông báo đẩy.'))
    } finally {
      end('push-test')
    }
  }

  async function onChangePassword(event: FormEvent) {
    event.preventDefault()
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới không khớp.')
      setOk(null)
      return
    }
    begin('password')
    try {
      await changePassword({ currentPassword, newPassword })
      ifMounted(() => {
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
        setOk('Đã đổi mật khẩu.')
      })
    } catch (err) {
      ifMounted(() =>
        setError(err instanceof ApiError ? err.message : 'Không đổi được mật khẩu.'),
      )
    } finally {
      end('password')
    }
  }

  async function onSaveBank(event: FormEvent) {
    event.preventDefault()
    begin('bank')
    try {
      const next = await updateProfile({
        name: me.name,
        bankBin: bankBin.trim() || null,
        accountNo: accountNo.trim() || null,
        accountName: accountName.trim() || null,
      })
      setMe(next)
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups })
      ifMounted(() => {
        setOk('Đã lưu thông tin nhận tiền — nhóm sẽ dùng để tạo VietQR động.')
        if (next.bankBin && next.accountNo) setBankOpen(false)
      })
    } catch (err) {
      ifMounted(() =>
        setError(err instanceof ApiError ? err.message : 'Không lưu được thông tin ngân hàng.'),
      )
    } finally {
      end('bank')
    }
  }

  async function onUploadQR(file: File | null) {
    if (!file) return
    begin('qr')
    try {
      let parsedNote = ''
      try {
        const parsed = await parseBankQrFromFile(file)
        if (parsed) {
          ifMounted(() => {
            setBankBin(parsed.bankBin)
            setAccountNo(parsed.accountNo)
          })
          const next = await updateProfile({
            name: me.name,
            bankBin: parsed.bankBin,
            accountNo: parsed.accountNo,
            accountName: accountName.trim() || me.accountName,
          })
          setMe(next)
          parsedNote = ' Đã đọc BIN + STK từ ảnh QR.'
          ifMounted(() => setBankOpen(false))
        }
      } catch {
        // ignore parse failures — still upload image
      }
      const next = await uploadPersonalQR(file)
      setMe(next)
      void queryClient.invalidateQueries({ queryKey: queryKeys.groups })
      ifMounted(() =>
        setOk(`Đã cập nhật QR.${parsedNote} Nhóm sẽ dùng ảnh này làm fallback.`),
      )
    } catch (err) {
      ifMounted(() =>
        setError(err instanceof ApiError ? err.message : 'Không tải được QR.'),
      )
    } finally {
      end('qr')
    }
  }

  async function onResendVerification() {
    begin('resend')
    try {
      const res = await resendVerification()
      ifMounted(() => setOk(`${res.message} (dev: xem link trong log API)`))
    } catch (err) {
      ifMounted(() =>
        setError(err instanceof ApiError ? err.message : 'Không gửi được email xác thực.'),
      )
    } finally {
      end('resend')
    }
  }

  const bankSummary =
    bankBin && accountNo
      ? `${VIET_BANKS.find((b) => b.bin === bankBin)?.name ?? bankBin} · ${accountNo}`
      : 'Chưa có BIN/STK — mở để sửa hoặc upload QR ở trên'

  const reminderSummary =
    reminderHours === 0
      ? 'Đang tắt'
      : `Mỗi ${reminderHours === 24 ? 'ngày' : reminderHours === 72 ? '3 ngày' : 'tuần'}`

  const pushSummary =
    pushStatus === 'loading'
      ? 'Đang kiểm tra…'
      : pushStatus === 'on'
        ? 'Đã bật trên máy này'
        : pushStatus === 'need-pwa'
          ? 'Cần thêm ra Home'
          : pushStatus === 'denied'
            ? 'Đã bị từ chối quyền'
            : pushStatus === 'unsupported'
              ? 'Máy không hỗ trợ'
              : 'Chưa bật'

  return (
    <div className="mx-auto w-full max-w-[720px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-8">
      <header className="flex items-center justify-between gap-3">
        <BackLink to={returnTo}>{returnLabel}</BackLink>
        <span className="min-[900px]:hidden">
          <UserChip me={me} unreadCount={unreadCount} />
        </span>
      </header>

      <h1 className="mt-5 font-display text-2xl font-bold tracking-[-0.2px] text-on-surface min-[900px]:mt-6 min-[900px]:text-[34px] min-[900px]:leading-10">
        Tài khoản cá nhân
      </h1>
      <p className="mt-1 text-sm text-on-surface-variant">
        Chỉ cần QR nhận tiền — tải một lần, mọi nhóm tự lấy.
      </p>

      <section className="mt-6 flex items-center gap-4 rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70">
        <span className="flex size-14 items-center justify-center rounded-full bg-surface-variant font-display text-lg font-bold text-primary">
          {initials(me.name)}
        </span>
        <div className="min-w-0">
          <p className="font-display text-lg font-semibold text-on-surface">{me.name}</p>
          <p className="truncate text-sm text-on-surface-variant">@{me.username}</p>
          <p className="truncate text-sm text-on-surface-variant">{me.email}</p>
        </div>
      </section>

      {!me.emailVerified ? (
        <section className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-warning-container/60 px-4 py-3 ring-1 ring-outline-variant/50">
          <p className="text-sm text-on-warning-container">
            Email chưa xác thực. Kiểm tra hộp thư hoặc gửi lại link.
          </p>
          <Button
            type="button"
            variant="outline"
            loading={pending === 'resend'}
            disabled={pending !== null}
            onClick={() => void onResendVerification()}
          >
            {pending === 'resend' ? 'Đang gửi…' : 'Gửi lại email'}
          </Button>
        </section>
      ) : null}

      {error ? (
        <p className="mt-4 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">{error}</p>
      ) : null}
      {ok ? (
        <p className="mt-4 rounded-lg bg-success-container px-3 py-2 text-xs text-on-success-container">{ok}</p>
      ) : null}

      <form
        onSubmit={(e) => void onSaveName(e)}
        className="mt-6 space-y-4 rounded-2xl bg-surface-lowest p-4 ring-1 ring-outline-variant/70 sm:p-5"
      >
        <h2 className="font-display text-base font-semibold text-on-surface">Tên hiển thị</h2>
        <TextField label="Họ tên" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" loading={pending === 'name'} disabled={pending !== null}>
          {pending === 'name' ? 'Đang lưu…' : 'Lưu tên'}
        </Button>
      </form>

      <section
        id="qr"
        ref={qrSectionRef}
        className={`mt-4 scroll-mt-20 space-y-3 rounded-2xl bg-surface-lowest p-4 sm:p-5 ${
          focusQr && !me.qrUrl ? 'ring-2 ring-primary' : 'ring-1 ring-outline-variant/70'
        }`}
      >
        <h2 className="font-display text-base font-semibold text-on-surface">QR nhận tiền (ảnh)</h2>
        <p className="text-xs text-on-surface-variant">
          Upload ảnh QR app ngân hàng. Hệ thống sẽ thử đọc BIN/STK từ ảnh.
        </p>
        {me.qrUrl ? (
          <img
            src={me.qrUrl}
            alt="QR nhận tiền"
            className="mx-auto h-44 w-44 rounded-xl bg-white object-contain p-2 ring-1 ring-outline-variant/60"
          />
        ) : (
          <p className="rounded-xl bg-surface-low px-3 py-6 text-center text-sm text-on-surface-variant">
            Chưa có QR — tải ảnh từ app ngân hàng lên.
          </p>
        )}
        <label className="inline-flex cursor-pointer">
          <span className="inline-flex items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary">
            <SpinnerLabel
              loading={pending === 'qr'}
              label={me.qrUrl ? 'Đổi ảnh QR' : 'Tải ảnh QR lên'}
              loadingLabel="Đang tải ảnh…"
            />
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={pending !== null}
            onChange={(e) => void onUploadQR(e.target.files?.[0] ?? null)}
          />
        </label>
      </section>

      <CollapsibleCard
        className="mt-4"
        title="Thông tin nhận tiền"
        summary={bankSummary}
        open={bankOpen}
        onToggle={() => setBankOpen((v) => !v)}
      >
        <form onSubmit={(e) => void onSaveBank(e)} className="space-y-3">
          <p className="text-xs text-on-surface-variant">
            Dự phòng khi đọc QR lỗi. Có BIN + STK thì nhóm tạo được VietQR động kèm số tiền.
          </p>
          <SelectField
            label="Ngân hàng"
            value={bankBin}
            onChange={setBankBin}
            disabled={pending !== null}
            searchable
            searchPlaceholder="Tìm theo tên hoặc BIN"
            placeholder="Chọn ngân hàng"
            options={[
              { value: '', label: 'Chọn ngân hàng' },
              ...VIET_BANKS.map((b) => ({
                value: b.bin,
                label: `${b.name} · ${b.short} (${b.bin})`,
              })),
            ]}
          />
          <TextField
            label="Số tài khoản"
            value={accountNo}
            onChange={(e) => setAccountNo(e.target.value)}
            autoComplete="off"
          />
          <TextField
            label="Tên chủ tài khoản"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            autoComplete="name"
          />
          <Button type="submit" variant="outline" loading={pending === 'bank'} disabled={pending !== null}>
            {pending === 'bank' ? 'Đang lưu…' : 'Lưu thông tin nhận tiền'}
          </Button>
        </form>
      </CollapsibleCard>

      <CollapsibleCard
        className="mt-4"
        title="Thông báo đẩy"
        summary={pushSummary}
        open={pushOpen}
        onToggle={() => setPushOpen((v) => !v)}
      >
        <div className="space-y-3">
          <p className="text-xs text-on-surface-variant">
            Bật để nhận banner khi có tin nhắn, @mention hoặc nhắc nợ — kể cả lúc đã tắt app. Nếu trước đó bấm Để sau,
            vào đây để bật lại.
          </p>
          {pushStatus === 'need-pwa' || needsIosHomeScreen() ? (
            <p className="rounded-xl bg-warning-container/60 px-3 py-2 text-xs text-on-warning-container">
              iPhone chỉ nhận thông báo khi mở từ icon Home.{' '}
              <Link to={routes.iosInstall} className="font-semibold underline underline-offset-2">
                Xem ảnh các bước thêm ra Home
              </Link>
              .
            </p>
          ) : null}
          {pushStatus === 'denied' ? (
            <p className="rounded-xl bg-warning-container/60 px-3 py-2 text-xs text-on-warning-container">
              Quyền thông báo đang bị tắt trong Cài đặt máy. Vào Cài đặt → ChiaLẹ → bật Thông báo, rồi quay lại đây.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {pushStatus !== 'on' ? (
              <Button
                type="button"
                disabled={pushStatus === 'unsupported' || pushStatus === 'loading' || pending !== null}
                loading={pending === 'push-on'}
                onClick={() => void onEnablePush()}
              >
                {pending === 'push-on' ? 'Đang bật…' : 'Bật thông báo'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                loading={pending === 'push-test'}
                disabled={pending !== null}
                onClick={() => void onTestPush()}
              >
                {pending === 'push-test' ? 'Đang gửi…' : 'Gửi thông báo thử'}
              </Button>
            )}
            {pushStatus === 'on' ? (
              <button
                type="button"
                disabled={pending !== null}
                onClick={() => void onDisablePush()}
                className="text-xs font-medium text-on-surface-variant underline-offset-2 hover:text-primary hover:underline disabled:opacity-50"
              >
                <SpinnerLabel
                  loading={pending === 'push-off'}
                  label="Tắt trên máy này"
                  loadingLabel="Đang tắt…"
                />
              </button>
            ) : null}
          </div>
        </div>
      </CollapsibleCard>

      <CollapsibleCard
        className="mt-4"
        title="Nhắc nợ"
        summary={reminderSummary}
        open={reminderOpen}
        onToggle={() => setReminderOpen((v) => !v)}
      >
        <div className="space-y-3">
          <p className="text-xs text-on-surface-variant">
            Chọn chu kỳ nhắc các khoản bạn còn phải trả. Nên bật thông báo đẩy ở mục trên để nhận khi tắt app.
          </p>
          <SelectField
            label="Chu kỳ nhắc"
            value={String(reminderHours)}
            disabled={pending !== null}
            onChange={(v) => void onSaveReminder(Number(v))}
            options={debtReminderOptions.map((opt) => ({
              value: String(opt.value),
              label: opt.label,
            }))}
          />
        </div>
      </CollapsibleCard>

      {canChangePassword ? (
        <CollapsibleCard
          className="mt-4"
          title="Đổi mật khẩu"
          summary="Mở để đổi mật khẩu"
          open={passwordOpen}
          onToggle={() => setPasswordOpen((v) => !v)}
        >
          <form onSubmit={(e) => void onChangePassword(e)} className="space-y-4">
            <TextField
              label="Mật khẩu hiện tại"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
            <TextField
              label="Mật khẩu mới"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
            <TextField
              label="Nhập lại mật khẩu mới"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
            <Button type="submit" variant="outline" loading={pending === 'password'} disabled={pending !== null}>
              {pending === 'password' ? 'Đang đổi…' : 'Đổi mật khẩu'}
            </Button>
          </form>
        </CollapsibleCard>
      ) : (
        <p className="mt-4 text-sm text-on-surface-variant">
          Tài khoản đăng nhập bằng Google — không đổi mật khẩu tại đây.
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        {me.isAdmin ? (
          <Button variant="outline" to={routes.admin}>
            Quản trị hệ thống
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          loading={signingOut}
          disabled={pending !== null}
          onClick={() => {
            setSigningOut(true)
            void signOut()
          }}
        >
          {signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
        </Button>
      </div>
      {pending ? <BusyOverlay label={pendingLabels[pending]} /> : null}
    </div>
  )
}

function CollapsibleCard({
  title,
  summary,
  open,
  onToggle,
  children,
  className = '',
}: {
  title: string
  summary: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-2xl bg-surface-lowest ring-1 ring-outline-variant/70 ${className}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-start justify-between gap-3 px-4 py-4 text-left sm:px-5"
      >
        <span className="min-w-0">
          <span className="block font-display text-base font-semibold text-on-surface">{title}</span>
          <span className="mt-0.5 block truncate text-xs text-on-surface-variant">{summary}</span>
        </span>
        <span
          className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      {open ? <div className="border-t border-outline-variant/50 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">{children}</div> : null}
    </section>
  )
}
