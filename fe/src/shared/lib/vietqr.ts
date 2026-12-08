/** Build NAPAS/VietQR EMVCo payload (transfer to account). */

export type VietQRInput = {
  bankBin: string
  accountNo: string
  /** Integer VND; omit for static (amount entered in banking app). */
  amount?: number | null
  /** Transfer description / nội dung CK (bank-safe, short). */
  addInfo?: string | null
  accountName?: string | null
}

function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, '0')
  return `${id}${len}${value}`
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF). */
export function crc16CcittFalse(payload: string): string {
  let crc = 0xffff
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) {
      if (crc & 0x8000) crc = ((crc << 1) ^ 0x1021) & 0xffff
      else crc = (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function buildVietQRPayload(input: VietQRInput): string {
  const bin = input.bankBin.replace(/\D/g, '')
  const account = input.accountNo.replace(/\s/g, '')
  if (bin.length < 6 || !account) {
    throw new Error('Thiếu mã ngân hàng hoặc số tài khoản')
  }

  const consumer = tlv('00', bin) + tlv('01', account)
  const merchantAccount =
    tlv('00', 'A000000727') + tlv('01', consumer) + tlv('02', 'QRIBFTTA')

  const amount =
    input.amount != null && Number.isFinite(input.amount) && input.amount > 0
      ? Math.floor(Number(input.amount)).toString()
      : null

  let body =
    tlv('00', '01') +
    tlv('01', amount ? '12' : '11') +
    tlv('38', merchantAccount) +
    tlv('53', '704')

  if (amount) body += tlv('54', amount)

  body += tlv('58', 'VN')

  const accountName = sanitizeAddInfo(input.accountName ?? '')
  if (accountName) body += tlv('59', accountName.slice(0, 25))

  const addInfo = sanitizeAddInfo(input.addInfo ?? '')
  if (addInfo) body += tlv('62', tlv('08', addInfo.slice(0, 25)))

  const withCrcId = `${body}6304`
  return withCrcId + crc16CcittFalse(withCrcId)
}

/** Strip accents / special chars for bank transfer note. */
export function sanitizeAddInfo(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildTransferNote(sessionTitle: string, fromNickname: string): string {
  const base = sanitizeAddInfo(`${sessionTitle} ${fromNickname}`)
  return base.slice(0, 25) || 'ChiaLe'
}

export function buildFullTransferMessage(opts: {
  bankName?: string | null
  accountNo: string
  accountName?: string | null
  amount: number
  addInfo: string
}): string {
  const lines = [
    opts.bankName ? `NH: ${opts.bankName}` : null,
    `STK: ${opts.accountNo}`,
    opts.accountName ? `Tên: ${opts.accountName}` : null,
    `Số tiền: ${formatPlainDong(opts.amount)}`,
    `Nội dung: ${opts.addInfo}`,
  ].filter(Boolean)
  return lines.join('\n')
}

function formatPlainDong(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(amount)}đ`
}

/** Try extract BIN + account from a scanned VietQR / NAPAS EMV string. */
export function parseVietQRPayload(payload: string): { bankBin: string; accountNo: string } | null {
  try {
    const merchant = findTlv(payload, '38')
    if (!merchant) return null
    const beneficiary = findTlv(merchant, '01')
    if (!beneficiary) return null
    const bin = findTlv(beneficiary, '00')
    const account = findTlv(beneficiary, '01')
    if (!bin || !account) return null
    return { bankBin: bin, accountNo: account }
  } catch {
    return null
  }
}

function findTlv(payload: string, id: string): string | null {
  let i = 0
  while (i + 4 <= payload.length) {
    const tag = payload.slice(i, i + 2)
    const len = Number(payload.slice(i + 2, i + 4))
    if (!Number.isFinite(len) || len < 0) return null
    const value = payload.slice(i + 4, i + 4 + len)
    if (tag === id) return value
    i += 4 + len
  }
  return null
}
