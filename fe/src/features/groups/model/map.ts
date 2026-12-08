import type { GroupDTO } from '../api/groups'
import type { GroupSummary } from './types'

const icons = ['hotpot', 'travel', 'sport'] as const

export function toSummary(dto: GroupDTO): GroupSummary {
  const icon = icons[Math.abs(hash(dto.name)) % icons.length]
  return {
    id: dto.id,
    name: dto.name,
    icon,
    status: dto.sessionCount === 0 ? 'open' : 'open',
    memberCount: dto.memberCount,
    sessionCount: dto.sessionCount,
    inviteCode: dto.inviteCode,
    latestLabel: dto.sessionCount === 0 ? 'Chưa có buổi' : 'Cập nhật',
    latestDate: '',
    netMinor: dto.netMinor ?? 0,
  }
}

function hash(value: string) {
  let n = 0
  for (let i = 0; i < value.length; i += 1) n = (n * 31 + value.charCodeAt(i)) | 0
  return n
}
