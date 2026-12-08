import type { GroupSummary } from './types'

/** UI preview until groups API is wired. */
export const demoGroups: GroupSummary[] = [
  {
    id: 'lau-toi-thu-6',
    name: 'Lẩu tối thứ 6',
    icon: 'hotpot',
    status: 'pending_review',
    memberCount: 6,
    sessionCount: 2,
    inviteCode: 'K7M2N9PQWXYZ',
    latestLabel: 'Buổi hôm nay',
    latestDate: '03/12',
    netMinor: 245_000,
  },
  {
    id: 'da-lat-4n3d',
    name: 'Đà Lạt 4N3D',
    icon: 'travel',
    status: 'open',
    memberCount: 7,
    sessionCount: 3,
    inviteCode: 'R4HT8X2WABCD',
    latestLabel: 'Cập nhật',
    latestDate: '28/11',
    netMinor: 350_000,
  },
  {
    id: 'cau-long-t3-t5',
    name: 'Team Cầu Lông T3-T5',
    icon: 'sport',
    status: 'closed',
    memberCount: 8,
    sessionCount: 12,
    inviteCode: 'P3Q9LM5CDEFG',
    latestLabel: 'Cập nhật',
    latestDate: '26/11',
    netMinor: -120_000,
  },
]

export const demoTotals = {
  receiveMinor: 595_000,
  payMinor: 120_000,
}
