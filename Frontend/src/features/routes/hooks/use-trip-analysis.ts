import { queryOptions, skipToken, useQuery } from '@tanstack/react-query'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { SelectedLocation } from '@/types/location'
import type { TripPlan } from '@/types/trip-plan'

export interface TripAnalysis {
  origin: SelectedLocation
  destination: SelectedLocation
  plan: TripPlan
}

export const tripAnalysisOptions = queryOptions<TripAnalysis>({
  queryKey: ['trip-analysis'],
  queryFn: skipToken,
  staleTime: Infinity,
  gcTime: Infinity,
  structuralSharing: false,
})

export function useTripAnalysis(): TripAnalysis | undefined {
  return useQuery(tripAnalysisOptions).data
}

export function useSelectedRoute() {
  const analysis = useTripAnalysis()
  const selectedRouteId = useWorkspaceStore((state) => state.selectedRouteId)
  return analysis?.plan.routes.find(({ id }) => id === selectedRouteId)
}
