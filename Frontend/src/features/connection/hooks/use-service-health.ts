import { useQuery } from '@tanstack/react-query'
import { fetchServiceHealth } from '../api/health-api'

const RECOVERY_CHECK_INTERVAL_MS = 30_000

export function useServiceHealth() {
  return useQuery({
    queryKey: ['service-health'],
    queryFn: ({ signal }) => fetchServiceHealth(signal),
    refetchInterval: ({ state }) => (state.status === 'error' ? RECOVERY_CHECK_INTERVAL_MS : false),
  })
}
