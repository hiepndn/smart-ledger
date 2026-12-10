import { useEffect, useMemo, useState } from 'react'

import {
  type BankAppOption,
  FALLBACK_BANK_APPS,
  buildVietQRDeepLink,
  fetchVietQRBankApps,
  readPreferredBankApp,
  savePreferredBankApp,
} from '@/shared/lib/bank-deeplinks'
import { sanitizeAddInfo } from '@/shared/lib/vietqr'

export function QuickBankTransferBar({
  bankBin,
  accountNo,
  accountName,
  amount,
  addInfo,
  onSaveQr,
  saveBusy = false,
  savedQr = false,
}: {
  bankBin: string
  accountNo: string
  accountName?: string | null
  amount: number
  addInfo: string
  onSaveQr?: () => void
  saveBusy?: boolean
  savedQr?: boolean
}) {
  const [apps, setApps] = useState<BankAppOption[]>(FALLBACK_BANK_APPS)
  const [selected, setSelected] = useState<BankAppOption | null>(() => readPreferredBankApp())
  const [pickerOpen, setPickerOpen] = useState(false)
  const [warningOpen, setWarningOpen] = useState(false)
  const [launchOnPick, setLaunchOnPick] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let active = true
    void fetchVietQRBankApps().then((list) => {
      if (!active || list.length === 0) return
      setApps(list)
      setSelected((prev) => {
        if (!prev) return prev
        const fresh = list.find((a) => a.appId === prev.appId)
        if (!fresh) return prev
        savePreferredBankApp(fresh)
        return fresh
      })
    })
    return () => {
      active = false
    }
  }, [])

  const deeplinkUrl = useMemo(() => {
    if (!selected) return null
    return buildVietQRDeepLink({
      appId: selected.appId,
      bankBin,
      accountNo,
      amount,
      addInfo,
      accountName,
    })
  }, [selected, bankBin, accountNo, amount, addInfo, accountName])

  const filteredApps = useMemo(() => {
    const q = sanitizeAddInfo(query).toLowerCase()
    if (!q) return apps
    return apps.filter((app) => {
      const hay = sanitizeAddInfo(`${app.appName} ${app.bankName} ${app.appId}`).toLowerCase()
      return hay.includes(q)
    })
  }, [apps, query])

  function openPicker(launchAfter: boolean) {
    setWarningOpen(false)
    setQuery('')
    setLaunchOnPick(launchAfter)
    setPickerOpen(true)
  }

  function handleSelect(app: BankAppOption) {
    setSelected(app)
    savePreferredBankApp(app)
    setPickerOpen(false)
    setLaunchOnPick(false)
    if (!app.autofill) {
      setWarningOpen(true)
    }
  }

  return (
    <>
      <div className="mt-4 rounded-2xl bg-surface-low px-3.5 py-3 ring-1 ring-outline-variant/60">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-on-surface-variant">Bằng ứng dụng</p>
            <button
              type="button"
              onClick={() => openPicker(false)}
              className="mt-1 flex max-w-full items-center gap-2 rounded-lg py-0.5 pr-1 text-left transition active:opacity-70"
              aria-label="Chọn ứng dụng ngân hàng"
            >
              {selected ? (
                <BankLogo app={selected} size="sm" />
              ) : (
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-high text-on-surface-variant ring-1 ring-outline-variant/60">
                  <BankPlaceholderIcon />
                </span>
              )}
              <span className="truncate text-sm font-semibold text-on-surface">
                {selected ? selected.appName : 'Chọn ngân hàng'}
              </span>
              <ChevronDownIcon />
            </button>
          </div>

          {selected && selected.autofill && deeplinkUrl ? (
            <a
              href={deeplinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary shadow-sm transition hover:bg-primary-container active:scale-[0.98]"
            >
              Chuyển khoản
            </a>
          ) : selected ? (
            <button
              type="button"
              onClick={() => setWarningOpen(true)}
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary shadow-sm transition hover:bg-primary-container active:scale-[0.98]"
            >
              Chuyển khoản
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openPicker(true)}
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-surface-highest px-5 text-sm font-semibold text-on-surface-variant transition hover:bg-surface-high active:scale-[0.98]"
            >
              Chuyển khoản
            </button>
          )}
        </div>
      </div>

      {pickerOpen ? (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal
          aria-labelledby="bank-app-picker-title"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="flex max-h-[82dvh] w-full max-w-md flex-col rounded-t-3xl bg-surface-lowest p-5 shadow-card sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="bank-app-picker-title" className="font-display text-base font-bold text-on-surface">
                  Chọn ứng dụng ngân hàng
                </h3>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {launchOnPick
                    ? 'Chọn app bạn đang dùng để mở chuyển khoản ngay.'
                    : 'ChiaLẹ sẽ nhớ lựa chọn này cho những lần sau.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-full bg-surface-high px-3 py-1 text-xs font-semibold text-on-surface"
              >
                Đóng
              </button>
            </div>

            <div className="mt-3">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm ngân hàng (VD: MB, Vietcombank, BIDV…)"
                className="h-10 w-full rounded-xl bg-surface-low px-3.5 text-sm text-on-surface ring-1 ring-inset ring-outline-variant/60 placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary"
              />
            </div>

            <ul className="mt-3 flex-1 space-y-1.5 overflow-y-auto p-0.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
              {filteredApps.length === 0 ? (
                <li className="py-8 text-center text-xs text-on-surface-variant">
                  Không tìm thấy ứng dụng phù hợp.
                </li>
              ) : (
                filteredApps.map((app) => {
                  const isActive = selected?.appId === app.appId
                  const rowHref =
                    launchOnPick && app.autofill
                      ? buildVietQRDeepLink({
                          appId: app.appId,
                          bankBin,
                          accountNo,
                          amount,
                          addInfo,
                          accountName,
                        })
                      : null
                  const rowClass = `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    isActive
                      ? 'bg-surface-variant/70 ring-1 ring-inset ring-primary/40'
                      : 'bg-surface-low/70 hover:bg-surface-high/80'
                  }`

                  const content = (
                    <>
                      <BankLogo app={app} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-on-surface">{app.appName}</p>
                        <p className="truncate text-[11px] text-on-surface-variant">{app.bankName}</p>
                      </div>
                      {app.autofill ? (
                        <span className="shrink-0 rounded-full bg-success-container px-2 py-0.5 text-[10px] font-semibold text-on-success-container">
                          Tự điền
                        </span>
                      ) : null}
                      {isActive ? (
                        <span className="shrink-0 text-primary" aria-label="Đang chọn">
                          <CheckIcon />
                        </span>
                      ) : null}
                    </>
                  )

                  return (
                    <li key={app.appId}>
                      {rowHref ? (
                        <a
                          href={rowHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => handleSelect(app)}
                          className={rowClass}
                        >
                          {content}
                        </a>
                      ) : (
                        <button type="button" onClick={() => handleSelect(app)} className={rowClass}>
                          {content}
                        </button>
                      )}
                    </li>
                  )
                })
              )}
            </ul>
          </div>
        </div>
      ) : null}

      {warningOpen && selected && !selected.autofill ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
          role="alertdialog"
          aria-modal
          aria-labelledby="bank-manual-warning-title"
          onClick={() => setWarningOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl bg-surface-lowest p-5 shadow-card sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <BankLogo app={selected} size="md" />
              <div className="min-w-0 flex-1">
                <span className="inline-flex rounded-full bg-warning-container px-2 py-0.5 text-[10px] font-semibold text-on-warning-container">
                  Chưa hỗ trợ tự điền
                </span>
                <h3
                  id="bank-manual-warning-title"
                  className="mt-1 font-display text-base font-bold text-on-surface"
                >
                  {selected.appName} không tự điền từ web
                </h3>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-on-surface-variant">
              {selected.appName} hiện chưa hỗ trợ nhận sẵn STK và số tiền khi mở từ web. Bạn hãy{' '}
              <span className="font-semibold text-on-surface">tải mã QR</span> rồi mở {selected.appName}{' '}
              → <span className="font-semibold text-on-surface">Quét QR từ thư viện</span> để tự điền đủ số tiền & nội dung.
            </p>

            <div className="mt-4 flex flex-col gap-2">
              {onSaveQr ? (
                <button
                  type="button"
                  disabled={saveBusy}
                  onClick={onSaveQr}
                  className={`inline-flex h-11 w-full items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98] disabled:opacity-60 ${
                    savedQr
                      ? 'bg-success-container text-on-success-container ring-1 ring-success/25'
                      : 'bg-primary text-on-primary shadow-sm hover:bg-primary-container'
                  }`}
                >
                  {saveBusy ? 'Đang tải mã QR…' : savedQr ? 'Đã lưu mã QR ✓' : 'Tải mã QR'}
                </button>
              ) : null}

              {deeplinkUrl ? (
                <a
                  href={deeplinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setWarningOpen(false)}
                  className={`inline-flex h-11 w-full items-center justify-center rounded-full px-4 text-sm font-semibold transition active:scale-[0.98] ${
                    savedQr
                      ? 'bg-primary text-on-primary shadow-sm hover:bg-primary-container'
                      : 'bg-surface-high text-on-surface hover:bg-surface-highest'
                  }`}
                >
                  {savedQr ? `Mở ${selected.appName} ngay` : `Vẫn mở ${selected.appName}`}
                </a>
              ) : null}
            </div>

            <div className="mt-3 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => openPicker(false)}
                className="font-semibold text-primary"
              >
                Đổi ngân hàng khác
              </button>
              <button
                type="button"
                onClick={() => setWarningOpen(false)}
                className="font-medium text-on-surface-variant"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

function BankLogo({ app, size }: { app: BankAppOption; size: 'sm' | 'md' }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const failed = !app.appLogo || failedUrl === app.appLogo
  const dim = size === 'sm' ? 'size-7 rounded-lg text-[10px]' : 'size-10 rounded-xl text-xs'

  if (failed) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center bg-white font-bold uppercase text-primary ring-1 ring-outline-variant/60 ${dim}`}
      >
        {app.appId.slice(0, 3)}
      </span>
    )
  }

  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-white p-0.5 ring-1 ring-outline-variant/60 ${dim}`}
    >
      <img
        src={app.appLogo}
        alt=""
        loading="lazy"
        onError={() => setFailedUrl(app.appLogo)}
        className="size-full object-contain"
      />
    </span>
  )
}

function ChevronDownIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4 shrink-0 text-on-surface-variant"
      aria-hidden
    >
      <path d="M5.5 7.5 10 12l4.5-4.5" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
      aria-hidden
    >
      <path d="m4.5 10.5 3.5 3.5 7.5-8" />
    </svg>
  )
}

function BankPlaceholderIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
      aria-hidden
    >
      <path d="M3 8h14L10 3.5 3 8Z" />
      <path d="M5 10v4.5M10 10v4.5M15 10v4.5M3 16.5h14" />
    </svg>
  )
}
