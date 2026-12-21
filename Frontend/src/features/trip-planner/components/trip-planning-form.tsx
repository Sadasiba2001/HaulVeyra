import { useFormContext } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import { useRecoverFocus } from '@/hooks/use-recover-focus'
import { useTripPlanning } from '../hooks/trip-planning-context'
import { useIsTripOutdated } from '../hooks/use-is-trip-outdated'
import { useLocationSelection } from '../hooks/use-location-selection'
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
  const { restoreCountry } = useLocationSelection()
  const isOutdated = useIsTripOutdated()
  const formRef = useRecoverFocus<HTMLFormElement>(Boolean(onKeepResults))

  const discardChanges = () => {
    reset()
    restoreCountry()
    onKeepResults?.()
  }

  return (
    <form
      ref={formRef}
      tabIndex={-1}
      noValidate
      aria-label="Trip details"
      className="grid gap-4 outline-none"
      onSubmit={(event) => {
        event.preventDefault()
        analyze()
      }}
    >
      <fieldset disabled={isAnalyzing} className="grid min-w-0 gap-4 disabled:opacity-60">
        <LocationFields />
        <DepartureField />
        <CargoWeightField />
        <CheckpointIntervalField />
      </fieldset>
      <div className="sticky -bottom-5 -mx-5 -mb-5 grid gap-2 border-t bg-background px-5 py-3">
        {error && !isAnalyzing && <PlanningFeedback error={error} />}
        {isAnalyzing ? (
          <AnalysisProgress onCancel={cancel} />
        ) : (
          <>
            {isOutdated && (
              <p role="status" className="text-[0.8125rem] leading-4 text-muted-foreground">
                The map still shows the previous analysis.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {onKeepResults && (
                <Button type="button" variant="outline" className="flex-1" onClick={discardChanges}>
                  Discard changes
                </Button>
              )}
              <AnalyzeRoutesButton key={retryAt} retryAt={retryAt} className="flex-1" />
            </div>
          </>
        )}
      </div>
    </form>
  )
}
