import { useFormContext, useFormState } from 'react-hook-form'
import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import type { TripFormValues } from '../schemas'

export function useIsTripOutdated(): boolean {
  const { control } = useFormContext<TripFormValues>()
  const { isDirty } = useFormState({ control })
  const hasAnalysis = useTripAnalysis() !== undefined
  return hasAnalysis && isDirty
}
