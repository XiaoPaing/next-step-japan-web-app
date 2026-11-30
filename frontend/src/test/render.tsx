/** Show the real app (all routes) at a given address, for tests. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { AuthProvider } from '@/auth/AuthProvider'
import { routes } from '@/router'

import { mockApi } from './mockApi'

type Routes = Parameters<typeof mockApi>[0]

/**
 * renderApp('/schools')                              as a guest
 * renderApp('/me', { api: signedInAs(makeUser()) })  as a signed-in student
 */
export function renderApp(path = '/', { api }: { api?: Routes } = {}) {
  const apiMock = mockApi(api)
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const result = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { ...result, router, api: apiMock }
}
