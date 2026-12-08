import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import { AdminLayout } from '@/app/layouts/AdminLayout'
import { AppShellLayout } from '@/app/layouts/AppShellLayout'
import { AuthLayout } from '@/app/layouts/AuthLayout'
import {
  GroupDiscussionPage,
  GroupInfoPage,
  GroupSplitPage,
  GroupStoragePage,
  GroupWorkspaceLayout,
} from '@/pages/group-detail'
import { CreateGroupPage } from '@/pages/group-new'
import { ForgotPasswordPage } from '@/pages/forgot-password'
import { HomePage } from '@/pages/home'
import { LandingPage } from '@/pages/landing'
import { LoginPage } from '@/pages/login'
import { NotFoundPage } from '@/pages/not-found'
import { NotificationsPage } from '@/pages/notifications'
import { ProfilePage } from '@/pages/profile'
import { QuickSplitPage } from '@/pages/quick-split'
import { ResetPasswordPage } from '@/pages/reset-password'
import { VerifyEmailPage } from '@/pages/verify-email'
import { AdminGroupsPage, AdminOverviewPage, AdminUsersPage } from '@/pages/admin'
import { routes } from '@/shared/config/routes'

const IosInstallPage = lazy(() =>
  import('@/pages/ios-install').then((m) => ({ default: m.IosInstallPage })),
)

function RouteLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-on-surface-variant">
      Đang tải…
    </div>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={routes.landing} element={<LandingPage />} />
        <Route path={routes.quickSplit} element={<QuickSplitPage />} />
        <Route
          path={routes.iosInstall}
          element={
            <Suspense fallback={<RouteLoading />}>
              <IosInstallPage />
            </Suspense>
          }
        />

        <Route element={<AuthLayout />}>
          <Route path={routes.login} element={<LoginPage />} />
          <Route path={routes.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={routes.resetPassword} element={<ResetPasswordPage />} />
          <Route path={routes.verifyEmail} element={<VerifyEmailPage />} />
        </Route>

        <Route element={<AdminLayout />}>
          <Route path={routes.admin} element={<AdminOverviewPage />} />
          <Route path={routes.adminGroups} element={<AdminGroupsPage />} />
          <Route path={routes.adminUsers} element={<AdminUsersPage />} />
        </Route>

        <Route element={<AppShellLayout />}>
          <Route path={routes.home} element={<HomePage />} />
          <Route path={routes.profile} element={<ProfilePage />} />
          <Route path={routes.notifications} element={<NotificationsPage />} />
          <Route path={routes.groupNew} element={<CreateGroupPage />} />
          <Route path="/groups/:groupId" element={<GroupWorkspaceLayout />}>
            <Route index element={<GroupSplitPage />} />
            <Route path="discussion" element={<GroupDiscussionPage />} />
            <Route path="storage" element={<GroupStoragePage />} />
            <Route path="info" element={<GroupInfoPage />} />
          </Route>
        </Route>

        <Route path="/app" element={<Navigate to={routes.home} replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}
