import { useFormContext } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { useRecoverFocus } from '@/hooks/use-recover-focus'
import { useTripPlanning } from '../hooks/trip-planning-context'
import type { TripFormValues } from '../schemas'
import { AnalysisProgress } from './analysis-progress'
import { AnalyzeRoutesButton } from './analyze-routes-button'
import { CargoWeightField } from './cargo-weight-field'
import { CheckpointIntervalField } from './checkpoint-interval-field'
import { DepartureField } from './departure-field'
import { LocationFields } from './location-fields'
import { PlanningFeedback } from './planning-feedback'

interface TripPlanningFormProps {
  onKeepResults?: () => void
}

export function TripPlanningForm({ onKeepResults }: TripPlanningFormProps) {
  const { reset } = useFormContext<TripFormValues>()
  const { analyze, cancel, error, isAnalyzing, retryAt } = useTripPlanning()
  const formRef = useRecoverFocus<HTMLFormElement>(Boolean(onKeepResults))

  const discardChanges = () => {
    reset()
    onKeepResults?.()
  }

  return (
    <form
      ref={formRef}
      tabIndex={-1}
      noValidate
      aria-label="Trip details"
      className="grid gap-5 outline-none"
      onSubmit={(event) => {
        event.preventDefault()
        analyze()
      }}
    >
      <fieldset disabled={isAnalyzing} className="grid min-w-0 gap-5 disabled:opacity-60">
        <LocationFields />
        <DepartureField />
        <CargoWeightField />
        <CheckpointIntervalField />
      </fieldset>
      {error && !isAnalyzing && <PlanningFeedback error={error} />}
      {isAnalyzing ? (
        <AnalysisProgress onCancel={cancel} />
      ) : (
        <div className="grid gap-2">
          <AnalyzeRoutesButton key={retryAt} retryAt={retryAt} />
          {onKeepResults && (
            <Button type="button" variant="ghost" onClick={discardChanges}>
              Discard changes
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
