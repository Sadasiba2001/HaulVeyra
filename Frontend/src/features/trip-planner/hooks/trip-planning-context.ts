import { createContext, use } from 'react'

export interface TripPlanning {
  isAnalyzing: boolean
  error: Error | null
  retryAt: number | null
  analyze: () => void
  cancel: () => void
}

export const TripPlanningContext = createContext<TripPlanning | null>(null)

export function useTripPlanning(): TripPlanning {
  const tripPlanning = use(TripPlanningContext)
  if (!tripPlanning) throw new Error('useTripPlanning must be used inside TripPlannerProvider')
  return tripPlanning
}
