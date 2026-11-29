/**
 * TanStack Query: fetches API data, caches it, and refetches when needed.
 * A list opened twice loads instantly the second time.
 */
import { QueryClient } from '@tanstack/react-query'

import { ApiError } from './api'

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000, // data counts as fresh for 1 minute
        refetchOnWindowFocus: false,
        // Retry network problems once, but never "not found" or "forbidden".
        retry: (failureCount, error) =>
          failureCount < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  })
}
