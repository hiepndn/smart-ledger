import { apiClient } from '@/shared/api/client'

export type SessionStatus = 'OPEN' | 'SETTLING' | 'ARCHIVED'
export type SplitType = 'EQUAL' | 'PERCENT' | 'EXACT' | 'SHARES' | 'CARRY_OVER'
export type TransferStatus = 'PENDING' | 'CONFIRMED' | 'ROLLED_OVER'
export type OptimizationMode = 'ONE_HUB' | 'MIN_TX' | 'MAX_ONE_PER_PERSON'

export type SessionSummaryDTO = {
  id: string
  groupId: string
  title: string
  sessionDate: string
  status: SessionStatus
  expenseCount: number
  totalAmount: number
  previewTitle: string
}

export type ExpenseSplitDTO = {
  memberId: string
  owedAmount: number
  shareValue: number | null
}

export type ExpenseDTO = {
  id: string
  title: string
  amount: number
  paidByMemberId: string
  splitType: SplitType
  receiptFileId: string | null
  createdAt: string
  splits: ExpenseSplitDTO[]
}

export type TransferDTO = {
  id: string
  fromMemberId: string
  toMemberId: string
  amount: number
  status: TransferStatus
  proofFileId: string | null
}

export type CarryOverCandidateDTO = {
  id: string
  sessionId: string
  sessionTitle: string
  fromMemberId: string
  toMemberId: string
  amount: number
}

export type MyLineDTO = {
  expenseId: string
  title: string
  owed: number
}

export type MySummaryDTO = {
  memberId: string
  owed: number
  prepaid: number
  paid: number
  net: number
  lines: MyLineDTO[]
}

export type SessionSnapshotDTO = {
  id: string
  groupId: string
  title: string
  sessionDate: string
  status: SessionStatus
  optimizationMode: OptimizationMode
  expenseCount: number
  totalAmount: number
  expenses: ExpenseDTO[]
  transfers: TransferDTO[]
  confirmedCount: number
  me: MySummaryDTO | null
}

export type CreateExpenseBody = {
  title: string
  amount: number
  paidByMemberId: string
  splitType: SplitType
  participantMemberIds: string[]
  percents?: Record<string, number>
  exactAmounts?: Record<string, number>
  shares?: Record<string, number>
  receiptFileId?: string | null
}

export function listSessions(groupId: string) {
  return apiClient<{ sessions: SessionSummaryDTO[] }>(`/api/v1/groups/${groupId}/sessions`)
}

export function createSession(groupId: string, title: string) {
  return apiClient<SessionSummaryDTO>(`/api/v1/groups/${groupId}/sessions`, {
    method: 'POST',
    body: { title },
  })
}

export function getSession(groupId: string, sessionId: string) {
  return apiClient<SessionSnapshotDTO>(`/api/v1/groups/${groupId}/sessions/${sessionId}`)
}

export type UpdateSessionBody = {
  title?: string
  status?: SessionStatus
  optimizationMode?: OptimizationMode
}

export function updateSession(groupId: string, sessionId: string, body: UpdateSessionBody) {
  return apiClient<SessionSnapshotDTO>(`/api/v1/groups/${groupId}/sessions/${sessionId}`, {
    method: 'PATCH',
    body,
  })
}

export function setSessionMode(groupId: string, sessionId: string, optimizationMode: OptimizationMode) {
  return updateSession(groupId, sessionId, { optimizationMode })
}

export function deleteSession(groupId: string, sessionId: string) {
  return apiClient<void>(`/api/v1/groups/${groupId}/sessions/${sessionId}`, {
    method: 'DELETE',
  })
}

export function addExpense(groupId: string, sessionId: string, body: CreateExpenseBody) {
  return apiClient<SessionSnapshotDTO>(`/api/v1/groups/${groupId}/sessions/${sessionId}/expenses`, {
    method: 'POST',
    body,
  })
}

export function updateExpense(
  groupId: string,
  sessionId: string,
  expenseId: string,
  body: CreateExpenseBody,
) {
  return apiClient<SessionSnapshotDTO>(
    `/api/v1/groups/${groupId}/sessions/${sessionId}/expenses/${expenseId}`,
    { method: 'PUT', body },
  )
}

export function deleteExpense(groupId: string, sessionId: string, expenseId: string) {
  return apiClient<SessionSnapshotDTO>(
    `/api/v1/groups/${groupId}/sessions/${sessionId}/expenses/${expenseId}`,
    { method: 'DELETE' },
  )
}

export function confirmTransfer(
  groupId: string,
  sessionId: string,
  settlementId: string,
  body?: { proofFileId?: string | null },
) {
  return apiClient<SessionSnapshotDTO>(
    `/api/v1/groups/${groupId}/sessions/${sessionId}/settlements/${settlementId}/confirm`,
    { method: 'POST', body: body ?? {} },
  )
}

export function attachTransferProof(
  groupId: string,
  sessionId: string,
  settlementId: string,
  proofFileId: string,
) {
  return apiClient<SessionSnapshotDTO>(
    `/api/v1/groups/${groupId}/sessions/${sessionId}/settlements/${settlementId}/proof`,
    { method: 'POST', body: { proofFileId } },
  )
}

export function listCarryOverCandidates(groupId: string, sessionId: string) {
  return apiClient<{ candidates: CarryOverCandidateDTO[] }>(
    `/api/v1/groups/${groupId}/sessions/${sessionId}/carry-over`,
  )
}

export function applyCarryOver(groupId: string, sessionId: string, settlementIds: string[]) {
  return apiClient<SessionSnapshotDTO>(
    `/api/v1/groups/${groupId}/sessions/${sessionId}/carry-over`,
    { method: 'POST', body: { settlementIds } },
  )
}
