/**
 * Every page address (URL) of the site, and which component shows it.
 * Pages that aren't built yet show a placeholder with the step that builds them.
 */
import type { RouteObject } from 'react-router'

import { AdminLayout } from '@/components/layout/AdminLayout'
import { RootLayout } from '@/components/layout/RootLayout'
import { PlaceholderPage } from '@/components/PlaceholderPage'
import { AuthPage } from '@/pages/AuthPage'
import { HomePage } from '@/pages/HomePage'
import { NotFoundPage } from '@/pages/NotFoundPage'

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'schools', element: <PlaceholderPage page="schools" step="1.4" /> },
      { path: 'schools/:schoolId', element: <PlaceholderPage page="schoolDetail" step="1.5" /> },
      { path: 'scholarships', element: <PlaceholderPage page="scholarships" step="1.6" /> },
      {
        path: 'scholarships/:scholarshipId',
        element: <PlaceholderPage page="scholarshipDetail" step="1.6" />,
      },
      { path: 'compare', element: <PlaceholderPage page="compare" step="2.2" /> },
      { path: 'open-campus', element: <PlaceholderPage page="openCampus" step="2.3" /> },
      { path: 'japanese', element: <PlaceholderPage page="japanese" step="3.2" /> },
      { path: 'me', element: <PlaceholderPage page="myPage" step="2.1" /> },
      { path: 'privacy', element: <PlaceholderPage page="privacy" step="Final" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: 'signin', element: <AuthPage mode="signIn" /> },
  { path: 'signup', element: <AuthPage mode="signUp" /> },
  {
    path: 'admin',
    element: <AdminLayout />,
    children: [{ index: true, element: <PlaceholderPage page="admin" step="1.8" /> }],
  },
]
