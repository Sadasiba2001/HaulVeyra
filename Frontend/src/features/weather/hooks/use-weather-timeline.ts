import { useQuery } from '@tanstack/react-query'
import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { getWeatherTimeline } from '../api/weather-timeline-api'

const UNUSED_TIMELINE_LIFETIME_MS = 60_000

export function useWeatherTimeline() {
  const timelineToken = useTripAnalysis()?.plan.timeline_token ?? ''

  return useQuery({
    queryKey: ['weather-timeline', timelineToken],
    queryFn: ({ signal }) => getWeatherTimeline(timelineToken, signal),
    enabled: timelineToken !== '',
    staleTime: Infinity,
    gcTime: UNUSED_TIMELINE_LIFETIME_MS,
    structuralSharing: false,
  })
}
