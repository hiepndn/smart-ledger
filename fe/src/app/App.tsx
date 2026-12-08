import { AppProviders } from '@/app/providers'
import { AppRouter } from '@/app/router'
import { PwaToasts } from '@/features/pwa'

export function App() {
  return (
    <AppProviders>
      <AppRouter />
      <PwaToasts />
    </AppProviders>
  )
}
