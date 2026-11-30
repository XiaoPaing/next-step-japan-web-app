/**
 * Every page address (URL) of the site, and which component shows it.
 * Pages that aren't built yet show a placeholder with the step that builds them.
 */
import type { RouteObject } from 'react-router'

import { RequireAuth } from '@/auth/RequireAuth'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { RootLayout } from '@/components/layout/RootLayout'
import { PlaceholderPage } from '@/components/PlaceholderPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { SignUpPage } from '@/pages/auth/SignUpPage'
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { SchoolSearchPage } from '@/pages/schools/SchoolSearchPage'

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'schools', element: <SchoolSearchPage /> },
      { path: 'schools/:schoolId', element: <PlaceholderPage page="schoolDetail" step="1.5" /> },
      { path: 'scholarships', element: <PlaceholderPage page="scholarships" step="1.6" /> },
      {
        path: 'scholarships/:scholarshipId',
        element: <PlaceholderPage page="scholarshipDetail" step="1.6" />,
      },
      { path: 'compare', element: <PlaceholderPage page="compare" step="2.2" /> },
      { path: 'open-campus', element: <PlaceholderPage page="openCampus" step="2.3" /> },
      { path: 'japanese', element: <PlaceholderPage page="japanese" step="3.2" /> },
      { path: 'privacy', element: <PlaceholderPage page="privacy" step="Final" /> },
      // Signed-in users only
      {
        element: <RequireAuth />,
        children: [{ path: 'me', element: <PlaceholderPage page="myPage" step="2.1" /> }],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  // Sign-in pages: own layout, no site header (design p.14)
  {
    element: <AuthLayout />,
    children: [
      { path: 'signin', element: <SignInPage /> },
      { path: 'signup', element: <SignUpPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
    ],
  },
  // Admins only (the API checks again on every request)
  {
    path: 'admin',
    element: (
      <RequireAuth admin>
        <AdminLayout />
      </RequireAuth>
    ),
    children: [{ index: true, element: <PlaceholderPage page="admin" step="1.8" /> }],
  },
]
