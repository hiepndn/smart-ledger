import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useOutletContext } from 'react-router-dom'

import {
  compressImage,
  deleteGroupFile,
  listGroupFiles,
  storageCategoryLabel,
  uploadGroupFile,
  type StorageCategory,
  type StorageFileDTO,
} from '@/features/storage'
import type { MemberDTO } from '@/features/members/api/members'
import { ApiError } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { routes } from '@/shared/config/routes'
import { bankNameByBin } from '@/shared/lib/banks'
import { initials } from '@/shared/lib/initials'
import { BackLink } from '@/shared/ui/BackLink'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/SelectField'
import { StaticQrImage } from '@/shared/ui/StaticQrImage'
import { VietQRCanvas } from '@/shared/ui/VietQRCanvas'

import { activeMembers, type GroupWorkspaceContext } from './workspace-context'

const CATEGORIES: Array<StorageCategory | 'ALL'> = ['ALL', 'RECEIPT', 'TRANSFER_PROOF', 'MISC']

export function StorageScreen() {
  const { group, groupId, members, sessions, me } = useOutletContext<GroupWorkspaceContext>()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [tab, setTab] = useState<'qr' | 'other'>('qr')
  const [copied, setCopied] = useState<string | null>(null)
  const [category, setCategory] = useState<StorageCategory | 'ALL'>('ALL')
  const [uploadCategory, setUploadCategory] = useState<StorageCategory>('RECEIPT')
  const [uploadSessionId, setUploadSessionId] = useState('')
  const [preview, setPreview] = useState<StorageFileDTO | null>(null)
  const [qrMember, setQrMember] = useState<MemberDTO | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const filesQuery = useQuery({
    queryKey: queryKeys.files(groupId),
    queryFn: () => listGroupFiles(groupId),
  })

  const allFiles = filesQuery.data?.files ?? []
  const files = category === 'ALL' ? allFiles : allFiles.filter((f) => f.category === category)

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const compressed = await compressImage(file)
      return uploadGroupFile(groupId, compressed, {
        category: uploadCategory,
        sessionId: uploadSessionId || null,
      })
    },
    onSuccess: async () => {
      setError(null)
      setMessage('Đã tải ảnh lên kho.')
      await queryClient.invalidateQueries({ queryKey: queryKeys.files(groupId) })
    },
    onError: (err) => {
      setMessage(null)
      setError(err instanceof ApiError ? err.message : 'Không tải được ảnh.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (fileId: string) => deleteGroupFile(groupId, fileId),
    onSuccess: async () => {
      setPreview(null)
      setError(null)
      setMessage('Đã xóa ảnh.')
      await queryClient.invalidateQueries({ queryKey: queryKeys.files(groupId) })
    },
    onError: (err) => {
      setMessage(null)
      setError(err instanceof ApiError ? err.message : 'Không xóa được ảnh.')
    },
  })

  const grouped = useMemo(() => groupFilesBySession(files, sessions), [files, sessions])
  const liveMembers = activeMembers(members)
  const withQr = liveMembers.filter((m) => m.qrUrl || m.accountNo)
  const qrCount = withQr.length
  const otherCount = allFiles.length
  const meAdmin = liveMembers.some((m) => m.isMe && m.role === 'ADMIN')
  const myMember = liveMembers.find((m) => m.isMe) ?? null
  const meHasQr = Boolean(
    me.qrUrl || (me.bankBin && me.accountNo) || (myMember && memberHasQr(myMember)),
  )
  const uploadQrState = {
    returnTo: routes.groupStorage(groupId),
    returnLabel: `Kho lưu trữ · ${group.name}`,
  }

  async function copyStk(id: string, member: MemberDTO) {
    if (!member.accountNo) return
    const lines = [
      member.bankBin ? `BIN: ${member.bankBin}` : null,
      `STK: ${member.accountNo}`,
      member.accountName ? `Tên: ${member.accountName}` : null,
    ].filter(Boolean)
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(id)
      window.setTimeout(() => setCopied(null), 1500)
    } catch {
      // ignore
    }
  }

  function openUpload() {
    setTab('other')
    fileInputRef.current?.click()
  }

  function onPickFile(file: File | null) {
    if (!file || uploadMutation.isPending) return
    setError(null)
    setMessage(null)
    uploadMutation.mutate(file)
  }

  function canDelete(file: StorageFileDTO) {
    return file.uploadedById === me.id || meAdmin
  }

  function uploaderLabel(userId: string) {
    const m = members.find((row) => row.userId === userId)
    if (!m) return 'Thành viên'
    return m.isMe ? `${m.nickname} (Bạn)` : m.nickname
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-4 min-[900px]:px-6 min-[900px]:py-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null
          e.target.value = ''
          onPickFile(file)
        }}
      />

      <header className="flex items-start justify-between gap-3 min-[900px]:hidden">
        <div>
          <BackLink to={routes.group(groupId)} replace>
            {group.name}
          </BackLink>
          <h1 className="mt-2 font-display text-xl font-bold text-on-surface">Kho lưu trữ</h1>
          <p className="text-xs text-on-surface-variant">Nhóm: {group.name}</p>
        </div>
        <Button size="md" className="shrink-0" loading={uploadMutation.isPending} onClick={openUpload}>
          {uploadMutation.isPending ? 'Đang tải…' : 'Tải lên'}
        </Button>
      </header>

      <header className="hidden items-start justify-between gap-4 min-[900px]:flex">
        <div>
          <h1 className="font-display text-[34px] leading-10 font-bold tracking-[-0.25px] text-on-surface">
            Kho lưu trữ — {group.name}
          </h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            QR của thành viên và hóa đơn / chứng từ theo từng buổi.
          </p>
        </div>
        <Button loading={uploadMutation.isPending} onClick={openUpload}>
          {uploadMutation.isPending ? 'Đang tải…' : 'Tải hóa đơn / chứng từ'}
        </Button>
      </header>

      {error ? (
        <p className="mt-4 rounded-lg bg-warning-container px-3 py-2 text-xs text-on-warning-container">{error}</p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-lg bg-success-container px-3 py-2 text-xs text-on-success-container">{message}</p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2 min-[900px]:hidden">
        <TabChip active={tab === 'qr'} onClick={() => setTab('qr')}>
          QR chuyển tiền ({qrCount})
        </TabChip>
        <TabChip active={tab === 'other'} onClick={() => setTab('other')}>
          Mục khác ({otherCount})
        </TabChip>
      </div>

      <div className="mt-5 grid gap-4 min-[900px]:mt-6 min-[900px]:grid-cols-2 min-[900px]:items-start">
        <section className={tab === 'qr' ? 'space-y-3' : 'hidden space-y-3 min-[900px]:block'}>
          <h2 className="hidden font-display text-sm font-semibold text-on-surface min-[900px]:flex">
            Thư mục: QR chuyển tiền ({qrCount})
          </h2>
          {!meHasQr ? (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-variant/75 px-3.5 py-3 ring-1 ring-primary/25">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-on-surface">Bạn chưa tải ảnh QR nhận tiền</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Tải 1 lần trong Tài khoản — mọi nhóm tự lấy khi chia tiền.
                </p>
              </div>
              <Link
                to={`${routes.profile}#qr`}
                state={uploadQrState}
                className="shrink-0 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-on-primary shadow-sm transition hover:bg-primary-container active:scale-[0.98]"
              >
                Tải QR ngay
              </Link>
            </div>
          ) : null}
          <p className="text-xs text-on-surface-variant min-[900px]:hidden">Chạm để xem mã QR</p>
          {liveMembers.length === 0 ? (
            <p className="rounded-2xl bg-surface-lowest p-4 text-sm text-on-surface-variant ring-1 ring-outline-variant/70">
              Chưa có thành viên.
            </p>
          ) : (
            <ul className="space-y-2">
              {liveMembers.map((m) => {
                const canPreview = memberHasQr(m)
                const rowClass =
                  'flex w-full items-center gap-3 rounded-2xl bg-surface-lowest p-3 text-left ring-1 ring-outline-variant/70'
                return (
                  <li key={m.id}>
                    {canPreview ? (
                      <button type="button" onClick={() => setQrMember(m)} className={rowClass}>
                        <MemberQrRow member={m} />
                      </button>
                    ) : m.isMe ? (
                      <Link
                        to={`${routes.profile}#qr`}
                        state={uploadQrState}
                        className={`${rowClass} transition hover:bg-surface-low active:scale-[0.99]`}
                      >
                        <MemberQrRow member={m} />
                      </Link>
                    ) : (
                      <div className={rowClass}>
                        <MemberQrRow member={m} />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {withQr.length === 0 && members.length > 0 ? (
            <p className="text-xs text-on-surface-variant">
              Tải QR trong Tài khoản cá nhân — nhóm sẽ tự lấy khi bạn tham gia.
            </p>
          ) : null}
        </section>

        <section className={tab === 'other' ? 'space-y-3' : 'hidden space-y-3 min-[900px]:block'}>
          <h2 className="hidden font-display text-sm font-semibold text-on-surface min-[900px]:block">
            Thư mục: Mục khác ({otherCount})
          </h2>

          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ring-1 ${
                  category === c
                    ? 'bg-primary text-on-primary ring-primary'
                    : 'bg-surface-low text-on-surface-variant ring-outline-variant/60'
                }`}
              >
                {c === 'ALL' ? 'Tất cả' : storageCategoryLabel[c]}
              </button>
            ))}
          </div>

          <div className="grid gap-3 rounded-2xl bg-surface-lowest p-3 ring-1 ring-outline-variant/70 sm:grid-cols-2 sm:gap-4">
            <SelectField
              label="Loại khi tải lên"
              value={uploadCategory}
              onChange={(v) => setUploadCategory(v as StorageCategory)}
              options={(Object.keys(storageCategoryLabel) as StorageCategory[]).map((c) => ({
                value: c,
                label: storageCategoryLabel[c],
              }))}
            />
            <SelectField
              label="Buổi (tuỳ chọn)"
              value={uploadSessionId}
              onChange={setUploadSessionId}
              options={[
                { value: '', label: 'Không gắn buổi' },
                ...sessions.map((s) => ({ value: s.id, label: s.title })),
              ]}
            />
          </div>

          {filesQuery.isLoading ? (
            <p className="rounded-2xl bg-surface-lowest p-5 text-sm text-on-surface-variant ring-1 ring-outline-variant/70">
              Đang tải kho ảnh…
            </p>
          ) : files.length === 0 ? (
            <div className="rounded-2xl bg-surface-lowest p-5 text-sm text-on-surface-variant ring-1 ring-outline-variant/70">
              Chưa có hóa đơn hay chứng từ. Bấm “Tải lên” để thêm ảnh bill.
            </div>
          ) : (
            <div className="space-y-4">
              {grouped.map((block) => (
                <div key={block.key}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                    {block.label}
                  </h3>
                  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {block.files.map((file) => (
                      <li key={file.id}>
                        <button
                          type="button"
                          onClick={() => setPreview(file)}
                          className="group w-full overflow-hidden rounded-xl bg-surface-lowest text-left ring-1 ring-outline-variant/70"
                        >
                          <div className="aspect-square bg-surface-high">
                            {file.url ? (
                              <img
                                src={file.url}
                                alt={storageCategoryLabel[file.category]}
                                className="size-full object-cover transition-opacity group-hover:opacity-90"
                              />
                            ) : (
                              <div className="flex size-full items-center justify-center text-xs text-on-surface-variant">
                                Không xem được
                              </div>
                            )}
                          </div>
                          <div className="space-y-0.5 p-2">
                            <p className="truncate text-[11px] font-semibold text-on-surface">
                              {storageCategoryLabel[file.category]}
                            </p>
                            <p className="truncate text-[10px] text-on-surface-variant">
                              {uploaderLabel(file.uploadedById)}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {qrMember ? (
        <MemberQrSheet
          member={qrMember}
          copied={copied === qrMember.id}
          onCopy={() => void copyStk(qrMember.id, qrMember)}
          onClose={() => setQrMember(null)}
        />
      ) : null}

      {preview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal
          onClick={() => setPreview(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-lg overflow-auto rounded-2xl bg-surface-lowest p-4 shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            {preview.url ? (
              <img
                src={preview.url}
                alt={storageCategoryLabel[preview.category]}
                className="mx-auto max-h-[60dvh] w-auto rounded-xl object-contain"
              />
            ) : null}
            <div className="mt-3 space-y-1 text-sm">
              <p className="font-semibold text-on-surface">{storageCategoryLabel[preview.category]}</p>
              <p className="text-xs text-on-surface-variant">
                {uploaderLabel(preview.uploadedById)} · {formatBytes(preview.sizeBytes)}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {canDelete(preview) ? (
                <Button
                  variant="outline"
                  loading={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(preview.id)}
                >
                  {deleteMutation.isPending ? 'Đang xóa…' : 'Xóa ảnh'}
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => setPreview(null)}>
                Đóng
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function memberHasQr(m: MemberDTO) {
  return Boolean(m.qrUrl) || Boolean(m.bankBin && m.accountNo)
}

function MemberQrRow({ member: m }: { member: MemberDTO }) {
  return (
    <>
      <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-high text-xs font-semibold text-on-surface-variant">
        {m.qrUrl ? (
          <img src={m.qrUrl} alt="" className="size-full object-cover" />
        ) : m.accountNo ? (
          <QrGlyph />
        ) : (
          initials(m.nickname)
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-on-surface">
          {m.nickname}
          {m.isMe ? ' (Bạn)' : ''}
        </p>
        <p className="truncate text-xs text-on-surface-variant">
          {memberHasQr(m)
            ? 'Bấm để xem QR nhận tiền'
            : m.isMe
              ? 'Bấm để tải ảnh QR của bạn lên'
              : m.accountNo
                ? m.accountNo
                : 'Chưa có QR'}
        </p>
      </div>
      {memberHasQr(m) ? (
        <span className="shrink-0 rounded-full bg-surface-variant px-3 py-1.5 text-[11px] font-semibold text-primary">
          Xem QR
        </span>
      ) : m.isMe ? (
        <span className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-on-primary">
          Tải QR
        </span>
      ) : null}
    </>
  )
}

function MemberQrSheet({
  member,
  copied,
  onCopy,
  onClose,
}: {
  member: MemberDTO
  copied: boolean
  onCopy: () => void
  onClose: () => void
}) {
  const canDynamic = Boolean(member.bankBin && member.accountNo)
  const bankName = bankNameByBin(member.bankBin)

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal
      aria-labelledby="member-qr-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-auto rounded-t-3xl bg-surface-lowest p-5 shadow-card sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="member-qr-title" className="font-display text-lg font-bold text-on-surface">
              QR {member.nickname}
              {member.isMe ? ' (Bạn)' : ''}
            </h2>
            <p className="mt-0.5 text-sm text-on-surface-variant">Quét để chuyển khoản</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-surface-high px-3 py-1 text-xs font-semibold text-on-surface"
          >
            Đóng
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center gap-2">
          {canDynamic && member.bankBin && member.accountNo ? (
            <>
              <VietQRCanvas
                input={{
                  bankBin: member.bankBin,
                  accountNo: member.accountNo,
                  accountName: member.accountName,
                }}
                size={320}
                className="w-full max-w-[320px] rounded-xl bg-white ring-1 ring-outline-variant/50"
              />
              <p className="text-center text-[11px] text-on-surface-variant">VietQR · nhập số tiền trên app ngân hàng</p>
            </>
          ) : member.qrUrl ? (
            <StaticQrImage
              src={member.qrUrl}
              alt={`QR ${member.nickname}`}
              caption="Ảnh QR đã tải lên — đưa gần camera để quét"
            />
          ) : null}
        </div>

        {member.accountNo ? (
          <dl className="mt-4 space-y-1.5 rounded-xl bg-surface-low px-3 py-3 text-sm ring-1 ring-outline-variant/50">
            {bankName ? (
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">Ngân hàng</dt>
                <dd className="font-medium text-on-surface">{bankName}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-on-surface-variant">STK</dt>
              <dd className="font-mono font-medium text-on-surface">{member.accountNo}</dd>
            </div>
            {member.accountName ? (
              <div className="flex justify-between gap-3">
                <dt className="text-on-surface-variant">Tên</dt>
                <dd className="font-medium text-on-surface">{member.accountName}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {member.accountNo ? (
            <Button type="button" variant="outline" onClick={onCopy}>
              {copied ? 'Đã chép STK' : 'Chép STK'}
            </Button>
          ) : null}
          <Button type="button" variant="outline" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    </div>
  )
}

function TabChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-11 rounded-xl text-sm font-semibold ring-1 ${
        active
          ? 'bg-surface-lowest text-primary ring-primary'
          : 'bg-surface-low text-on-surface-variant ring-outline-variant/60'
      }`}
    >
      {children}
    </button>
  )
}

function groupFilesBySession(
  files: StorageFileDTO[],
  sessions: GroupWorkspaceContext['sessions'],
) {
  const titleById = new Map(sessions.map((s) => [s.id, s.title]))
  const buckets = new Map<string, { key: string; label: string; files: StorageFileDTO[] }>()

  for (const file of files) {
    const key = file.sessionId ?? 'none'
    const label = file.sessionId
      ? (titleById.get(file.sessionId) ?? 'Buổi đã xóa')
      : 'Chưa gắn buổi'
    const bucket = buckets.get(key) ?? { key, label, files: [] }
    bucket.files.push(file)
    buckets.set(key, bucket)
  }

  return Array.from(buckets.values())
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function QrGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 text-on-surface-variant" fill="none" aria-hidden>
      <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="2.2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="14" y="3.5" width="6.5" height="6.5" rx="2.2" stroke="currentColor" strokeWidth="1.6" />
      <rect x="3.5" y="14" width="6.5" height="6.5" rx="2.2" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M14.2 14.5h3M18.8 14.5h1.2M14.2 17.2h1.4M17 17.2h3M14.2 20h5.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}
