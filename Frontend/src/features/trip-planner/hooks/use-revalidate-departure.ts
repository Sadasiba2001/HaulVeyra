import { useFormContext } from 'react-hook-form'
import type { TripFormValues } from '../schemas'

export function useRevalidateDeparture(): () => void {
  const { getValues, trigger } = useFormContext<TripFormValues>()

  return () => {
    const isComplete = getValues(['departureDate', 'departureTime']).every(Boolean)
    if (isComplete) void trigger(['departureDate', 'departureTime', 'departureOccurrence'])
  }
}
