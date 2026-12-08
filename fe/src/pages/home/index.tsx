import { useOutletContext } from 'react-router-dom'

import { GroupHome } from '@/features/groups'
import type { AppShellContext } from '@/app/layouts/shell-context'

export function HomePage() {
  const { me, unreadCount } = useOutletContext<AppShellContext>()
  return <GroupHome me={me} unreadCount={unreadCount} />
}
