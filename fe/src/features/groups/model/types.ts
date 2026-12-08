export type GroupStatus = 'pending_review' | 'open' | 'closed'

export type GroupSummary = {
  id: string
  name: string
  icon: 'hotpot' | 'travel' | 'sport'
  status: GroupStatus
  memberCount: number
  sessionCount: number
  inviteCode: string
  latestLabel: string
  latestDate: string
  netMinor: number
}
