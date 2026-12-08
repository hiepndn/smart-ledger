import { create } from 'zustand'

export type TypingPeer = {
  memberId: string
  nickname: string
  until: number
}

type TypingState = {
  byGroup: Record<string, TypingPeer[]>
  setTyping: (groupId: string, memberId: string, nickname: string) => void
  clearMember: (groupId: string, memberId: string) => void
  prune: (groupId: string) => void
}

const TTL_MS = 3200
/** Stable empty snapshot — `?? []` in selectors causes infinite re-renders. */
export const EMPTY_TYPING_PEERS: TypingPeer[] = []

export const useTypingStore = create<TypingState>((set, get) => ({
  byGroup: {},
  setTyping: (groupId, memberId, nickname) => {
    const until = Date.now() + TTL_MS
    const prev = get().byGroup[groupId] ?? EMPTY_TYPING_PEERS
    const next = prev.filter((p) => p.memberId !== memberId)
    next.push({ memberId, nickname, until })
    set({ byGroup: { ...get().byGroup, [groupId]: next } })
  },
  clearMember: (groupId, memberId) => {
    const prev = get().byGroup[groupId]
    if (!prev?.length) return
    set({
      byGroup: {
        ...get().byGroup,
        [groupId]: prev.filter((p) => p.memberId !== memberId),
      },
    })
  },
  prune: (groupId) => {
    const prev = get().byGroup[groupId]
    if (!prev?.length) return
    const now = Date.now()
    const next = prev.filter((p) => p.until > now)
    if (next.length === prev.length) return
    set({
      byGroup: {
        ...get().byGroup,
        [groupId]: next.length ? next : EMPTY_TYPING_PEERS,
      },
    })
  },
}))

export function formatTypingLabel(peers: TypingPeer[]): string | null {
  const now = Date.now()
  const live = peers.filter((p) => p.until > now)
  if (live.length === 0) return null
  if (live.length === 1) return `${live[0].nickname} đang nhập…`
  if (live.length === 2) return `${live[0].nickname} và ${live[1].nickname} đang nhập…`
  return `${live[0].nickname} và ${live.length - 1} người khác đang nhập…`
}
