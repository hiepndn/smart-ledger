import { sanitizeAddInfo } from '@/shared/lib/vietqr'

export type BankAppOption = {
  appId: string
  appName: string
  bankName: string
  appLogo: string
  autofill: boolean
  monthlyInstall?: number
}

const PREFERRED_APP_KEY = 'chial.bank.preferredApp.v1'
const APPS_CACHE_PREFIX = 'chial.bank.deeplinkApps.v1.'
const CACHE_TTL_MS = 24 * 60 * 60 * 1000

/** Map 6-digit NAPAS BIN -> VietQR bank code used in dl.vietqr.io/pay `ba=<stk>@<code>`. */
const BIN_TO_VIETQR_CODE: Record<string, string> = {
  '970436': 'vcb',
  '970415': 'icb',
  '970418': 'bidv',
  '970405': 'vba',
  '970422': 'mb',
  '970407': 'tcb',
  '970416': 'acb',
  '970432': 'vpb',
  '970423': 'tpb',
  '970403': 'stb',
  '970437': 'hdb',
  '970454': 'vccb',
  '970441': 'vib',
  '970443': 'shb',
  '970431': 'eib',
  '970426': 'msb',
  '970449': 'lpb',
  '970448': 'ocb',
  '970429': 'scb',
  '970438': 'bvb',
  '970452': 'klb',
  '970400': 'sgicb',
  '970409': 'bab',
  '970419': 'ncb',
  '970424': 'shbvn',
  '970425': 'abb',
  '970427': 'vab',
  '970428': 'nab',
  '970430': 'pgb',
  '970433': 'vietbank',
  '970439': 'pbvn',
  '970440': 'seab',
  '970442': 'hlbvn',
  '970446': 'coopbank',
  '970457': 'wvn',
  '970458': 'uob',
  '970421': 'vrb',
  '970455': 'ibk',
  '970456': 'ibk',
  '546034': 'cake',
  '546035': 'ubank',
}

/** Fallback list used immediately & when VietQR API is unreachable. */
export const FALLBACK_BANK_APPS: BankAppOption[] = [
  { appId: 'mb', appName: 'MB Bank', bankName: 'Ngân hàng TMCP Quân đội', appLogo: 'https://cdn.vietqr.io/bank-app-icon/mb-ios.webp', autofill: true, monthlyInstall: 400000 },
  { appId: 'icb', appName: 'VietinBank iPay', bankName: 'Ngân hàng TMCP Công thương Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/icb-ios.webp', autofill: true, monthlyInstall: 200000 },
  { appId: 'bidv', appName: 'BIDV SmartBanking', bankName: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/bidv-ios.webp', autofill: true, monthlyInstall: 100000 },
  { appId: 'acb', appName: 'ACB ONE', bankName: 'Ngân hàng TMCP Á Châu', appLogo: 'https://cdn.vietqr.io/bank-app-icon/acb-ios.webp', autofill: true, monthlyInstall: 60000 },
  { appId: 'ocb', appName: 'OCB OMNI', bankName: 'Ngân hàng TMCP Phương Đông', appLogo: 'https://cdn.vietqr.io/bank-app-icon/ocb-ios.webp', autofill: true, monthlyInstall: 60000 },
  { appId: 'tcb', appName: 'Techcombank Mobile', bankName: 'Ngân hàng TMCP Kỹ thương Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/tcb-ios.webp', autofill: false, monthlyInstall: 300000 },
  { appId: 'vcb', appName: 'VCB Digibank', bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/vcb-ios.webp', autofill: false, monthlyInstall: 200000 },
  { appId: 'vpb', appName: 'VPBank NEO', bankName: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', appLogo: 'https://cdn.vietqr.io/bank-app-icon/vpb-ios.webp', autofill: false, monthlyInstall: 200000 },
  { appId: 'vba', appName: 'Agribank Plus', bankName: 'Ngân hàng Nông nghiệp và PTNT Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/vba-ios.webp', autofill: false, monthlyInstall: 100000 },
  { appId: 'tpb', appName: 'TPBank Mobile', bankName: 'Ngân hàng TMCP Tiên Phong', appLogo: 'https://cdn.vietqr.io/bank-app-icon/tpb-ios.webp', autofill: false, monthlyInstall: 90000 },
  { appId: 'cake', appName: 'CAKE - Digital Banking', bankName: 'Ngân hàng số CAKE by VPBank', appLogo: 'https://cdn.vietqr.io/bank-app-icon/cake-ios.webp', autofill: false, monthlyInstall: 90000 },
  { appId: 'lpb', appName: 'LPBank', bankName: 'Ngân hàng TMCP Lộc Phát Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/lpb-ios.webp', autofill: false, monthlyInstall: 60000 },
  { appId: 'timo', appName: 'Timo Digital Bank', bankName: 'Timo Digital Bank by BVBank', appLogo: 'https://cdn.vietqr.io/bank-app-icon/timo-ios.webp', autofill: false, monthlyInstall: 60000 },
  { appId: 'vib-2', appName: 'MyVIB', bankName: 'Ngân hàng TMCP Quốc tế Việt Nam', appLogo: 'https://cdn.vietqr.io/bank-app-icon/vib-2-ios.webp', autofill: false, monthlyInstall: 40000 },
  { appId: 'hdb', appName: 'HDBank', bankName: 'Ngân hàng TMCP Phát triển TP.HCM', appLogo: 'https://cdn.vietqr.io/bank-app-icon/hdb-ios.webp', autofill: false, monthlyInstall: 30000 },
  { appId: 'shb', appName: 'SHB SAHA', bankName: 'Ngân hàng TMCP Sài Gòn - Hà Nội', appLogo: 'https://cdn.vietqr.io/bank-app-icon/shb-ios.webp', autofill: false, monthlyInstall: 20000 },
]

export function detectMobilePlatform(): 'ios' | 'android' {
  if (typeof navigator === 'undefined') return 'android'
  const ua = navigator.userAgent
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return isIos ? 'ios' : 'android'
}

export function vietqrCodeByBin(bankBin: string): string {
  const clean = bankBin.replace(/\D/g, '')
  return BIN_TO_VIETQR_CODE[clean] ?? clean
}

const DEFAULT_RETURN_URL = 'https://chiale.vercel.app'

function resolveReturnUrl(override?: string | null): string {
  if (override) return override
  if (typeof window !== 'undefined') {
    const { protocol, hostname, href } = window.location
    // dl.vietqr.io drops autofill ticket when `url` points to localhost.
    if (protocol === 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return href
    }
  }
  return DEFAULT_RETURN_URL
}

export function buildVietQRDeepLink(opts: {
  appId: string
  bankBin: string
  accountNo: string
  amount?: number | null
  addInfo?: string | null
  accountName?: string | null
  returnUrl?: string | null
}): string {
  const bankCode = vietqrCodeByBin(opts.bankBin)
  const account = opts.accountNo.replace(/\s/g, '')
  const params = new URLSearchParams()
  params.set('app', opts.appId)
  params.set('ba', `${account}@${bankCode}`)

  if (opts.amount != null && Number.isFinite(opts.amount) && opts.amount > 0) {
    params.set('am', String(Math.floor(opts.amount)))
  }

  const tn = sanitizeAddInfo(opts.addInfo ?? '').slice(0, 25)
  if (tn) params.set('tn', tn)

  const bn = sanitizeAddInfo(opts.accountName ?? '').slice(0, 25)
  if (bn) params.set('bn', bn)

  // Required by dl.vietqr.io/pay to issue the autofill claim ticket.
  params.set('url', resolveReturnUrl(opts.returnUrl))

  return `https://dl.vietqr.io/pay?${params.toString()}`
}

export function readPreferredBankApp(): BankAppOption | null {
  try {
    const raw = localStorage.getItem(PREFERRED_APP_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<BankAppOption>
    if (!parsed.appId || !parsed.appName) return null
    return {
      appId: parsed.appId,
      appName: parsed.appName,
      bankName: parsed.bankName ?? parsed.appName,
      appLogo: parsed.appLogo ?? '',
      autofill: Boolean(parsed.autofill),
      monthlyInstall: parsed.monthlyInstall,
    }
  } catch {
    return null
  }
}

export function savePreferredBankApp(app: BankAppOption) {
  try {
    localStorage.setItem(PREFERRED_APP_KEY, JSON.stringify(app))
  } catch {
    // ignore storage quota / private mode
  }
}

type RawVietQRApp = {
  appId?: unknown
  appName?: unknown
  bankName?: unknown
  appLogo?: unknown
  autofill?: unknown
  monthlyInstall?: unknown
}

function stripBidi(s: string): string {
  return s.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim()
}

function normalizeApps(raw: unknown): BankAppOption[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && 'apps' in raw && Array.isArray((raw as { apps?: unknown }).apps)
      ? ((raw as { apps: unknown[] }).apps)
      : raw &&
          typeof raw === 'object' &&
          'data' in raw &&
          (raw as { data?: { apps?: unknown } }).data &&
          Array.isArray((raw as { data: { apps?: unknown } }).data.apps)
        ? ((raw as { data: { apps: unknown[] } }).data.apps)
        : []

  const seen = new Set<string>()
  const out: BankAppOption[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const r = item as RawVietQRApp
    const appId = typeof r.appId === 'string' ? r.appId.trim() : ''
    const appName = typeof r.appName === 'string' ? stripBidi(r.appName) : ''
    if (!appId || !appName || seen.has(appId)) continue
    seen.add(appId)
    out.push({
      appId,
      appName,
      bankName: typeof r.bankName === 'string' && stripBidi(r.bankName) ? stripBidi(r.bankName) : appName,
      appLogo: typeof r.appLogo === 'string' ? r.appLogo.trim() : '',
      autofill: r.autofill === true || r.autofill === 1 || r.autofill === '1',
      monthlyInstall: typeof r.monthlyInstall === 'number' ? r.monthlyInstall : undefined,
    })
  }

  out.sort((a, b) => {
    if (a.autofill !== b.autofill) return a.autofill ? -1 : 1
    return (b.monthlyInstall ?? 0) - (a.monthlyInstall ?? 0)
  })
  return out
}

const memoryCache = new Map<'ios' | 'android', BankAppOption[]>()

function readCachedApps(platform: 'ios' | 'android'): BankAppOption[] | null {
  const mem = memoryCache.get(platform)
  if (mem && mem.length > 0) return mem
  try {
    const raw = localStorage.getItem(`${APPS_CACHE_PREFIX}${platform}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { ts?: number; apps?: BankAppOption[] }
    if (!parsed.ts || !Array.isArray(parsed.apps) || parsed.apps.length === 0) return null
    if (Date.now() - parsed.ts > CACHE_TTL_MS) return null
    memoryCache.set(platform, parsed.apps)
    return parsed.apps
  } catch {
    return null
  }
}

export async function fetchVietQRBankApps(): Promise<BankAppOption[]> {
  const platform = detectMobilePlatform()
  const cached = readCachedApps(platform)
  if (cached) return cached

  const url =
    platform === 'ios'
      ? 'https://api.vietqr.io/v2/ios-app-deeplinks'
      : 'https://api.vietqr.io/v2/android-app-deeplinks'

  try {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 5000)
    const response = await fetch(url, { signal: controller.signal })
    window.clearTimeout(timer)
    if (!response.ok) return FALLBACK_BANK_APPS
    const apps = normalizeApps(await response.json())
    if (apps.length === 0) return FALLBACK_BANK_APPS
    memoryCache.set(platform, apps)
    try {
      localStorage.setItem(
        `${APPS_CACHE_PREFIX}${platform}`,
        JSON.stringify({ ts: Date.now(), apps }),
      )
    } catch {
      // ignore
    }
    return apps
  } catch {
    return FALLBACK_BANK_APPS
  }
}
