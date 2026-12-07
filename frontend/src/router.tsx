/**
 * Every page address (URL) of the site, and which component shows it.
 *
 * Most pages are loaded only when someone opens them (`lazy`), so the first visit
 * downloads less (HLD §10: first page load under 3 s on 4G). The home page and the
 * layouts are loaded straight away. Pages that aren't built yet show a placeholder.
 */
import type { RouteObject } from 'react-router'

import { RequireAuth } from '@/auth/RequireAuth'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { AuthLayout } from '@/components/layout/AuthLayout'
import { RootLayout } from '@/components/layout/RootLayout'
import { PageLoading } from '@/components/PageLoading'
import { PlaceholderPage } from '@/components/PlaceholderPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    hydrateFallbackElement: <PageLoading />,
    children: [
      { index: true, lazy: () => import('@/pages/home/HomePage').then((m) => ({ Component: m.HomePage })) },
      {
        path: 'schools',
        lazy: () =>
          import('@/pages/schools/SchoolSearchPage').then((m) => ({ Component: m.SchoolSearchPage })),
      },
      {
        path: 'schools/:schoolId',
        lazy: () =>
          import('@/pages/schools/SchoolDetailPage').then((m) => ({ Component: m.SchoolDetailPage })),
      },
      {
        path: 'scholarships',
        lazy: () =>
          import('@/pages/scholarships/ScholarshipSearchPage').then((m) => ({
            Component: m.ScholarshipSearchPage,
          })),
      },
      {
        path: 'scholarships/:scholarshipId',
        lazy: () =>
          import('@/pages/scholarships/ScholarshipDetailPage').then((m) => ({
            Component: m.ScholarshipDetailPage,
          })),
      },
      {
        path: 'open-campus',
        lazy: () => import('@/pages/calendar/OpenCampusPage').then((m) => ({ Component: m.OpenCampusPage })),
      },
      {
        path: 'japanese',
        lazy: () => import('@/pages/japanese/JapanesePage').then((m) => ({ Component: m.JapanesePage })),
      },
      { path: 'privacy', element: <PlaceholderPage page="privacy" step="Final" /> },
      { path: 'about', lazy: () => import('@/pages/about/AboutPage').then((m) => ({ Component: m.AboutPage })) },
      {
        path: 'unsubscribe',
        lazy: () => import('@/pages/me/UnsubscribePage').then((m) => ({ Component: m.UnsubscribePage })),
      },
      // Signed-in users only
      {
        element: <RequireAuth />,
        children: [
          {
            path: 'me',
            lazy: () => import('@/pages/me/MyPage').then((m) => ({ Component: m.MyPage })),
            children: [
              { index: true, lazy: () => import('@/pages/me/MyPage').then((m) => ({ Component: m.MyFavorites })) },
              {
                path: 'words',
                lazy: () => import('@/pages/me/MySavedWords').then((m) => ({ Component: m.MySavedWords })),
              },
              {
                path: 'reminders',
                lazy: () => import('@/pages/me/MySettings').then((m) => ({ Component: m.MyReminders })),
              },
              {
                path: 'account',
                lazy: () => import('@/pages/me/MySettings').then((m) => ({ Component: m.MyAccount })),
              },
            ],
          },
          {
            path: 'compare',
            lazy: () => import('@/pages/compare/ComparePage').then((m) => ({ Component: m.ComparePage })),
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  // Sign-in pages: own layout, no site header (design p.14)
  {
    element: <AuthLayout />,
    hydrateFallbackElement: <PageLoading />,
    children: [
      {
        path: 'signin',
        lazy: () => import('@/pages/auth/SignInPage').then((m) => ({ Component: m.SignInPage })),
      },
      {
        path: 'signup',
        lazy: () => import('@/pages/auth/SignUpPage').then((m) => ({ Component: m.SignUpPage })),
      },
      {
        path: 'forgot-password',
        lazy: () =>
          import('@/pages/auth/ForgotPasswordPage').then((m) => ({ Component: m.ForgotPasswordPage })),
      },
      {
        path: 'reset-password',
        lazy: () =>
          import('@/pages/auth/ResetPasswordPage').then((m) => ({ Component: m.ResetPasswordPage })),
      },
      {
        path: 'verify-email',
        lazy: () =>
          import('@/pages/auth/VerifyEmailPage').then((m) => ({ Component: m.VerifyEmailPage })),
      },
    ],
  },
  // Admins only (the API checks again on every request)
  {
    path: 'admin',
    hydrateFallbackElement: <PageLoading />,
    element: (
      <RequireAuth admin>
        <AdminLayout />
      </RequireAuth>
    ),
    children: [
      {
        index: true,
        lazy: () =>
          import('@/pages/admin/AdminDashboardPage').then((m) => ({ Component: m.AdminDashboardPage })),
      },
      {
        path: 'schools',
        lazy: () => import('@/pages/admin/AdminListPages').then((m) => ({ Component: m.AdminSchoolsPage })),
      },
      {
        path: 'schools/new',
        lazy: () => import('@/pages/admin/AdminSchoolEditPage').then((m) => ({ Component: m.AdminSchoolEditPage })),
      },
      {
        path: 'schools/:schoolId',
        lazy: () => import('@/pages/admin/AdminSchoolEditPage').then((m) => ({ Component: m.AdminSchoolEditPage })),
      },
      {
        path: 'majors/new',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminMajorEditPage })),
      },
      {
        path: 'majors/:majorId',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminMajorEditPage })),
      },
      {
        path: 'admissions/new',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminAdmissionEditPage })),
      },
      {
        path: 'admissions/:admissionId',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminAdmissionEditPage })),
      },
      {
        path: 'events/new',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminEventEditPage })),
      },
      {
        path: 'events/:eventId',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminEventEditPage })),
      },
      {
        path: 'scholarships',
        lazy: () => import('@/pages/admin/AdminListPages').then((m) => ({ Component: m.AdminScholarshipsPage })),
      },
      {
        path: 'scholarships/new',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminScholarshipEditPage })),
      },
      {
        path: 'scholarships/:scholarshipId',
        lazy: () => import('@/pages/admin/AdminRecordPages').then((m) => ({ Component: m.AdminScholarshipEditPage })),
      },
      {
        path: 'import',
        lazy: () => import('@/pages/admin/AdminImportPage').then((m) => ({ Component: m.AdminImportPage })),
      },
      {
        path: 'hot-topics',
        lazy: () => import('@/pages/admin/AdminHotTopicsPage').then((m) => ({ Component: m.AdminHotTopicsPage })),
      },
      {
        path: 'reports',
        lazy: () => import('@/pages/admin/AdminReportsPage').then((m) => ({ Component: m.AdminReportsPage })),
      },
      {
        path: 'users',
        lazy: () => import('@/pages/admin/AdminUsersPage').then((m) => ({ Component: m.AdminUsersPage })),
      },
      {
        path: 'review',
        lazy: () => import('@/pages/admin/AdminReviewPage').then((m) => ({ Component: m.AdminReviewPage })),
      },
    ],
  },
]
