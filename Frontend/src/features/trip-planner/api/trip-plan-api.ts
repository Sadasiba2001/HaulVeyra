import { requestData } from '@/lib/api/client'
import type { TripPlan, TripPlanRequest } from '@/types/trip-plan'

const PLANNING_TIMEOUT_MS = 65_000

export function planTrip(request: TripPlanRequest, signal: AbortSignal): Promise<TripPlan> {
  return requestData<TripPlan>({
    method: 'POST',
    url: '/trips/plan/',
    data: request,
    signal,
    timeout: PLANNING_TIMEOUT_MS,
  })
}
