import type { Dispatch, SetStateAction } from 'react'

import type { Me } from '@/features/auth/api/session'

export type AdminShellContext = {
  me: Me
  setMe: Dispatch<SetStateAction<Me | null>>
  query: string
  setQuery: (value: string) => void
  signOut: () => Promise<void>
}
