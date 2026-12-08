import { BrowserRouter } from 'react-router-dom'

import { AppProviders } from '@/app/providers'
import { AppRouter } from '@/app/router'
import { PwaToasts } from '@/features/pwa'

export function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <AppRouter />
        <PwaToasts />
      </BrowserRouter>
    </AppProviders>
  )
}
