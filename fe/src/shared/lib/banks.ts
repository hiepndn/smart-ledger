/** Common VietQR / NAPAS BINs (6-digit). */
export type BankOption = { bin: string; name: string; short: string }

export const VIET_BANKS: BankOption[] = [
  { bin: '970436', name: 'Vietcombank', short: 'VCB' },
  { bin: '970415', name: 'VietinBank', short: 'CTG' },
  { bin: '970418', name: 'BIDV', short: 'BIDV' },
  { bin: '970405', name: 'Agribank', short: 'AGR' },
  { bin: '970422', name: 'MB Bank', short: 'MB' },
  { bin: '970407', name: 'Techcombank', short: 'TCB' },
  { bin: '970416', name: 'ACB', short: 'ACB' },
  { bin: '970432', name: 'VPBank', short: 'VPB' },
  { bin: '970423', name: 'TPBank', short: 'TPB' },
  { bin: '970403', name: 'Sacombank', short: 'STB' },
  { bin: '970437', name: 'HDBank', short: 'HDB' },
  { bin: '970454', name: 'VietCapital Bank', short: 'VCCB' },
  { bin: '970441', name: 'VIB', short: 'VIB' },
  { bin: '970443', name: 'SHB', short: 'SHB' },
  { bin: '970431', name: 'Eximbank', short: 'EIB' },
  { bin: '970426', name: 'MSB', short: 'MSB' },
  { bin: '970449', name: 'LienVietPostBank', short: 'LPB' },
  { bin: '970448', name: 'OCB', short: 'OCB' },
  { bin: '970414', name: 'Timo / Ban Viet', short: 'BVB' },
  { bin: '970429', name: 'SCB', short: 'SCB' },
  { bin: '970438', name: 'BaoViet Bank', short: 'BVB' },
  { bin: '970452', name: 'KienlongBank', short: 'KLB' },
  { bin: '970400', name: 'Saigonbank', short: 'SGB' },
  { bin: '970409', name: 'Bac A Bank', short: 'BAB' },
  { bin: '970419', name: 'NCB', short: 'NCB' },
  { bin: '970424', name: 'Shinhan Bank', short: 'SHBVN' },
  { bin: '970425', name: 'ABBank', short: 'ABB' },
  { bin: '970427', name: 'VietABank', short: 'VAB' },
  { bin: '970428', name: 'Nam A Bank', short: 'NAB' },
  { bin: '970430', name: 'PGbank', short: 'PGB' },
  { bin: '970433', name: 'VietBank', short: 'VIETBANK' },
  { bin: '970439', name: 'Public Bank VN', short: 'PBVN' },
  { bin: '970440', name: 'SeABank', short: 'SSB' },
  { bin: '970442', name: 'Hong Leong VN', short: 'HLBVN' },
  { bin: '970446', name: 'Co-opBank', short: 'COOP' },
  { bin: '970457', name: 'Woori Bank', short: 'WVN' },
  { bin: '970458', name: 'UOB VN', short: 'UOB' },
  { bin: '970421', name: 'VRB', short: 'VRB' },
  { bin: '970455', name: 'IBK - HN', short: 'IBK' },
  { bin: '970456', name: 'IBK - HCM', short: 'IBK' },
  { bin: '546034', name: 'CAKE by VPBank', short: 'CAKE' },
  { bin: '546035', name: 'Ubank by VPBank', short: 'UBANK' },
  { bin: '971005', name: 'Viettel Money', short: 'VTT' },
  { bin: '971011', name: 'VNPT Money', short: 'VNPT' },
]

export function bankNameByBin(bin: string | null | undefined): string | null {
  if (!bin) return null
  const hit = VIET_BANKS.find((b) => b.bin === bin)
  return hit?.name ?? null
}
