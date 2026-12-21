import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormProvider, useForm } from 'react-hook-form'
import { ApiError } from '@/lib/api/api-error'
import { TripPlanningContext } from '../hooks/trip-planning-context'
import { useTripPlanRequest } from '../hooks/use-trip-plan-request'
import {
  EMPTY_TRIP_FORM,
  tripFormSchema,
  type TripFormValues,
  type TripSubmission,
} from '../schemas'
import { getFieldProblems } from '../utils/planning-error'

export function TripPlannerProvider({ children }: { children: ReactNode }) {
  const form = useForm<TripFormValues, unknown, TripSubmission>({
    defaultValues: EMPTY_TRIP_FORM,
    mode: 'onTouched',
    resolver: zodResolver(tripFormSchema),
  })

  const { isAnalyzing, error, retryAt, submit, cancel } = useTripPlanRequest({
    onSuccess: () => form.reset(form.getValues()),
    onError: (requestError) => {
      if (!(requestError instanceof ApiError)) return
      for (const { field, message } of getFieldProblems(requestError)) {
        form.setError(field, { type: 'server', message })
      }
    },
  })

  const analyze = () => void form.handleSubmit(submit)()

  return (
    <TripPlanningContext value={{ isAnalyzing, error, retryAt, analyze, cancel }}>
      <FormProvider {...form}>{children}</FormProvider>
    </TripPlanningContext>
  )
}
