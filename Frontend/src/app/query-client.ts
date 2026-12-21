import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api/api-error'

const MAXIMUM_RETRIES = 1
const STALE_TIME_MS = 5 * 60 * 1000
const TEMPORARY_STATUSES = new Set([502, 503, 504])

export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (failureCount >= MAXIMUM_RETRIES || !(error instanceof ApiError)) return false
  return error.kind === 'network' || TEMPORARY_STATUSES.has(error.status ?? 0)
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: shouldRetryQuery,
      },
      mutations: { retry: false },
    },
  })
}
