import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { tripAnalysisOptions } from '@/features/routes/hooks/use-trip-analysis'
import { ApiError } from '@/lib/api/api-error'
import { useMapStore } from '@/stores/map-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { TripPlan } from '@/types/trip-plan'
import { planTrip } from '../api/trip-plan-api'
import type { TripSubmission } from '../schemas'

interface TripPlanRequestCallbacks {
  onSuccess: () => void
  onError: (error: Error) => void
}

function getRetryTime(error: Error): number | null {
  const seconds = error instanceof ApiError ? error.retryAfterSeconds : null
  return seconds === null ? null : Date.now() + seconds * 1000
}

export function useTripPlanRequest({ onSuccess, onError }: TripPlanRequestCallbacks) {
  const queryClient = useQueryClient()
  const showResults = useWorkspaceStore((state) => state.showResults)
  const resetForecast = useMapStore((state) => state.resetForecast)
  const controllerRef = useRef<AbortController | null>(null)
  const [retryAt, setRetryAt] = useState<number | null>(null)

  const mutation = useMutation({
    gcTime: 0,
    mutationFn: ({ submission, signal }: { submission: TripSubmission; signal: AbortSignal }) =>
      planTrip(submission.request, signal),
    onMutate: () => setRetryAt(null),
    onSuccess: (plan: TripPlan, { submission, signal }) => {
      if (signal.aborted) return
      const { origin, destination } = submission
      queryClient.setQueryData(tripAnalysisOptions.queryKey, { origin, destination, plan })
      resetForecast()
      showResults(plan.recommendation.route_id ?? plan.routes[0]?.id ?? null)
      onSuccess()
    },
    onError: (error) => {
      setRetryAt(getRetryTime(error))
      onError(error)
    },
    onSettled: () => {
      controllerRef.current = null
    },
  })

  return {
    isAnalyzing: mutation.isPending,
    error: mutation.error,
    retryAt,
    submit: (submission: TripSubmission) => {
      if (controllerRef.current) return
      const controller = new AbortController()
      controllerRef.current = controller
      mutation.mutate({ submission, signal: controller.signal })
    },
    cancel: () => controllerRef.current?.abort(),
  }
}
