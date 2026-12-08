import type { Me } from '@/features/auth/api/session'

export type AppShellContext = {
  me: Me
  setMe: (me: Me) => void
  unreadCount: number
  signOut: () => Promise<void>
}
