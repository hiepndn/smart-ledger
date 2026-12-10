import { useMemo, useRef, useState } from 'react'

import { ApiError } from '@/shared/api/client'
import type { MemberDTO } from '@/features/members/api/members'
import {
  attachTransferProof,
  type SessionSnapshotDTO,
} from '@/features/sessions/api/sessions'
import { compressImage, deleteGroupFile, uploadGroupFile } from '@/features/storage'
import { detectMobilePlatform } from '@/shared/lib/bank-deeplinks'
import { bankNameByBin } from '@/shared/lib/banks'
import { formatDong } from '@/shared/lib/money'
import {
  buildFullTransferMessage,
  buildTransferNote,
  sanitizeAddInfo,
} from '@/shared/lib/vietqr'
import { QuickBankTransferBar } from '@/features/settlements/components/QuickBankTransferBar'
import { Button } from '@/shared/ui/Button'
import { SpinnerLabel } from '@/shared/ui/Spinner'
import { StaticQrImage } from '@/shared/ui/StaticQrImage'
import { VietQRCanvas } from '@/shared/ui/VietQRCanvas'

export type TransferPayTarget = {
  settlementId: string
  toMemberId: string
  fromMemberId: string
  amount: number
  sessionTitle: string
  proofFileId?: string | null
  status?: 'PENDING' | 'CONFIRMED' | 'ROLLED_OVER'
}

export function TransferPaySheet({
  groupId,
  sessionId,
  members,
  transfer,
  onClose,
  onUpdated,
}: {
  groupId: string
  sessionId: string
  members: MemberDTO[]
  transfer: TransferPayTarget
  onClose: () => void
  onUpdated?: (snap: SessionSnapshotDTO) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [proofFileId, setProofFileId] = useState<string | null>(transfer.proofFileId ?? null)
  const [proofPreview, setProofPreview] = useState<string | null>(null)
  const [proofBusy, setProofBusy] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const proofUploadLock = useRef(false)
  const [saveBusy, setSaveBusy] = useState(false)
  const [savedQr, setSavedQr] = useState(false)

  const payee = members.find((m) => m.id === transfer.toMemberId) ?? null
  const payer = members.find((m) => m.id === transfer.fromMemberId) ?? null
  const me = members.find((m) => m.isMe)
  const isPayer = Boolean(me && me.id === transfer.fromMemberId)
  const canAttach =
    me?.id === transfer.fromMemberId || me?.id === transfer.toMemberId

  const addInfo = useMemo(
    () => buildTransferNote(transfer.sessionTitle, payer?.nickname ?? 'ChiaLe'),
    [transfer.sessionTitle, payer?.nickname],
  )

  const canDynamic = Boolean(payee?.bankBin && payee?.accountNo)
  const isCompleted = transfer.status === 'CONFIRMED' || transfer.status === 'ROLLED_OVER'
  const bankName = bankNameByBin(payee?.bankBin)

  async function saveQr() {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-vietqr-canvas]')
    if (!canvas) {
      setError('Không tìm thấy ảnh QR để lưu.')
      return
    }
    setError(null)
    setSaveBusy(true)
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('empty')
      const slug = sanitizeAddInfo(payee?.nickname ?? 'chiale').replace(/\s+/g, '-').toLowerCase() || 'chiale'
      const filename = `vietqr-${slug}.png`
      const file = new File([blob], filename, { type: 'image/png' })

      // On iOS, native Share Sheet lets user tap "Lưu hình ảnh" directly into Photos.
      if (
        detectMobilePlatform() === 'ios' &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({ files: [file], title: 'VietQR ChiaLẹ' })
        return
      }

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setSavedQr(true)
      window.setTimeout(() => setSavedQr(false), 2000)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError('Không lưu được ảnh QR.')
    } finally {
      setSaveBusy(false)
    }
  }

  async function shareQr() {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-vietqr-canvas]')
    if (!canvas || !navigator.share) {
      setError('Trình duyệt không hỗ trợ chia sẻ ảnh.')
      return
    }
    setShareBusy(true)
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('empty')
      const file = new File([blob], 'vietqr-chiale.png', { type: 'image/png' })
      await navigator.share({
        files: [file],
        title: 'VietQR ChiaLẹ',
        text: buildFullTransferMessage({
          bankName,
          accountNo: payee?.accountNo ?? '',
          accountName: payee?.accountName,
          amount: transfer.amount,
          addInfo,
        }),
      })
    } catch {
      setError('Không chia sẻ được ảnh QR.')
    } finally {
      setShareBusy(false)
    }
  }

  async function onPickProof(file: File | null) {
    if (!file || !canAttach || proofUploadLock.current) return
    proofUploadLock.current = true
    setError(null)
    setProofBusy(true)
    const previousId = proofFileId
    try {
      const compressed = await compressImage(file)
      const uploaded = await uploadGroupFile(groupId, compressed, {
        category: 'TRANSFER_PROOF',
        sessionId,
      })
      const next = await attachTransferProof(groupId, sessionId, transfer.settlementId, uploaded.id)
      setProofFileId(uploaded.id)
      setProofPreview(uploaded.url ?? URL.createObjectURL(compressed))
      onUpdated?.(next)
      if (previousId && previousId !== uploaded.id) {
        try {
          await deleteGroupFile(groupId, previousId)
        } catch {
          // orphan cleanup best-effort
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không gắn bill CK được.')
    } finally {
      proofUploadLock.current = false
      setProofBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-auto rounded-t-3xl bg-surface-lowest p-5 shadow-card sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-on-surface">Chuyển khoản</h2>
            <p className="mt-0.5 text-sm text-on-surface-variant">
              {payer?.nickname ?? 'Ai đó'} → {payee?.nickname ?? 'Người nhận'} · {formatDong(transfer.amount)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-surface-high px-3 py-1 text-xs font-semibold text-on-surface"
          >
            Đóng
          </button>
        </div>

        <div className="mt-4">
          {canDynamic && payee?.bankBin && payee.accountNo ? (
            <div className="flex flex-col items-center gap-2">
              <VietQRCanvas
                input={{
                  bankBin: payee.bankBin,
                  accountNo: payee.accountNo,
                  amount: transfer.amount,
                  addInfo,
                  accountName: payee.accountName,
                }}
                size={320}
                className="w-full max-w-[320px] rounded-xl bg-white ring-1 ring-outline-variant/50"
              />
              <p className="text-center text-[11px] text-on-surface-variant">
                VietQR động · đã kèm số tiền + nội dung
              </p>
            </div>
          ) : payee?.qrUrl ? (
            <StaticQrImage
              src={payee.qrUrl}
              alt={`QR ${payee.nickname}`}
              caption="QR tĩnh — chưa có BIN/STK để gắn số tiền. Nhờ người nhận điền ngân hàng trong Tài khoản."
            />
          ) : (
            <p className="rounded-xl bg-warning-container px-3 py-3 text-sm text-on-warning-container">
              {payee?.nickname ?? 'Người nhận'} chưa có STK/QR. Nhờ họ cập nhật trong Tài khoản cá nhân.
            </p>
          )}
        </div>

        {payee?.accountNo ? (
          <dl className="mt-4 space-y-1.5 rounded-xl bg-surface-low px-3 py-3 text-sm ring-1 ring-outline-variant/50">
            {bankName ? (
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">Ngân hàng</dt>
                <dd className="font-medium text-on-surface">{bankName}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">STK</dt>
              <dd className="font-mono font-medium text-on-surface">{payee.accountNo}</dd>
            </div>
            {payee.accountName ? (
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">Tên</dt>
                <dd className="font-medium text-on-surface">{payee.accountName}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Số tiền</dt>
              <dd className="font-mono font-semibold text-on-surface">{formatDong(transfer.amount)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">Nội dung</dt>
              <dd className="max-w-[60%] truncate text-right font-medium text-on-surface">{addInfo}</dd>
            </div>
          </dl>
        ) : null}

        {isCompleted ? (
          <p className="mt-4 rounded-xl bg-success-container/70 px-3.5 py-2.5 text-xs font-medium text-on-success-container ring-1 ring-success/20">
            Khoản này đã được xác nhận chuyển xong.
          </p>
        ) : isPayer && canDynamic && payee?.bankBin && payee.accountNo ? (
          <QuickBankTransferBar
            bankBin={payee.bankBin}
            accountNo={payee.accountNo}
            accountName={payee.accountName}
            amount={transfer.amount}
            addInfo={addInfo}
            onSaveQr={() => void saveQr()}
            saveBusy={saveBusy}
            savedQr={savedQr}
          />
        ) : null}

        {canDynamic && typeof navigator !== 'undefined' && 'share' in navigator ? (
          <Button
            type="button"
            variant="outline"
            className="mt-3 w-full"
            loading={shareBusy}
            onClick={() => void shareQr()}
          >
            {shareBusy ? 'Đang chia sẻ…' : 'Chia sẻ ảnh QR'}
          </Button>
        ) : null}

        {canAttach ? (
          <div className="mt-4 rounded-xl bg-surface-low px-3 py-3 ring-1 ring-outline-variant/50">
            <p className="text-[13px] font-medium text-on-surface">Bill chuyển khoản</p>
            <div className="mt-2 flex items-center gap-3">
              <label
                className={`inline-flex h-9 items-center rounded-lg bg-surface-lowest px-3 text-xs font-semibold text-on-surface ring-1 ring-outline-variant/60 ${
                  proofBusy ? 'pointer-events-none opacity-60' : 'cursor-pointer'
                }`}
              >
                <SpinnerLabel
                  loading={proofBusy}
                  label={proofFileId ? 'Đổi bill' : 'Gắn ảnh bill'}
                  loadingLabel="Đang upload…"
                />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={proofBusy}
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null
                    e.target.value = ''
                    void onPickProof(f)
                  }}
                />
              </label>
              {proofFileId ? (
                <span className="text-[11px] font-medium text-success">Đã gắn</span>
              ) : (
                <span className="text-[11px] text-on-surface-variant">Tuỳ chọn</span>
              )}
            </div>
            {proofPreview ? (
              <img
                src={proofPreview}
                alt="Bill CK"
                className="mt-2 max-h-28 rounded-lg object-cover ring-1 ring-outline-variant/50"
              />
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p className="mt-3 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  )
}
