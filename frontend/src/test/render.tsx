/** Show the real app (all routes) at a given address, for tests. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'

import { AuthProvider } from '@/auth/AuthProvider'
import { routes } from '@/router'

import { mockApi } from './mockApi'

type Routes = Parameters<typeof mockApi>[0]

/**
 * await renderApp('/schools')                              as a guest
 * await renderApp('/me', { api: signedInAs(makeUser()) })  as a signed-in student
 *
 * It waits until the page has loaded: most pages download their code on demand
 * (lazy routes), so they are not there immediately.
 */
export async function renderApp(path = '/', { api }: { api?: Routes } = {}) {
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
  await waitFor(() => {
    const loading = document.querySelector('[data-testid="page-loading"]')
    if (!router.state.initialized || loading) throw new Error('page still loading')
  })
  return { ...result, router, api: apiMock }
}
