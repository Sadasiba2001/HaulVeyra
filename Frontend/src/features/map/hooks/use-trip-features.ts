import { useMemo } from 'react'
import type { TripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { createTripFeatures, readMapRoutes } from '../utils/trip-features'

export function useTripFeatures(analysis: TripAnalysis) {
  return useMemo(() => {
    const mapRoutes = readMapRoutes(analysis.plan.routes)
    return { mapRoutes, features: createTripFeatures(analysis, mapRoutes) }
  }, [analysis])
}
