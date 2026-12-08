export type AdminGroupStatus = 'active' | 'warning'
export type AdminUserStatus = 'active' | 'locked'

export type AdminTrafficDay = {
  date: string
  label: string
  visitors: number
  expenses: number
}

export type AdminGroupRow = {
  id: string
  name: string
  inviteCode: string
  memberCount: number
  status: AdminGroupStatus
}

export type AdminUserRow = {
  id: string
  name: string
  email: string
  username: string
  isAdmin: boolean
  groupCount: number
  status: AdminUserStatus
}

export type AdminOverview = {
  dau: number
  dauDeltaPct: number | null
  online: number
  activeGroups7d: number
  activeGroupsDeltaPct: number | null
  optimizedValueToday: number
  expenseCountToday: number
  groupCount: number
  userCount: number
  traffic: AdminTrafficDay[]
  groups: AdminGroupRow[]
  users: AdminUserRow[]
}
