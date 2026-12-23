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
      className="grid gap-3 outline-none md:gap-4 [@media(max-height:600px)]:max-md:gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        analyze()
      }}
    >
      <fieldset
        disabled={isAnalyzing}
        className="grid min-w-0 gap-3.5 disabled:opacity-60 md:gap-4 [@media(max-height:600px)]:max-md:gap-2"
      >
        <LocationFields />
        <DepartureField />
        <div className="grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] items-start gap-3 md:contents">
          <CargoWeightField />
          <CheckpointIntervalField />
        </div>
      </fieldset>
      <div className="sticky -bottom-3 -mx-4 -mb-3 grid gap-2 bg-background px-4 pt-1 pb-3 md:-bottom-5 md:-mx-5 md:-mb-5 md:border-t md:px-5 md:py-3">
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
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1 max-[380px]:text-xs max-md:h-12 max-md:px-2"
                  onClick={discardChanges}
                >
                  Discard changes
                </Button>
              )}
              <AnalyzeRoutesButton
                key={retryAt}
                retryAt={retryAt}
                className={
                  onKeepResults
                    ? 'h-12 flex-1 max-[380px]:text-xs max-md:px-2 md:h-11'
                    : 'h-12 flex-1 text-base md:h-11 md:text-sm'
                }
              />
            </div>
          </>
        )}
      </div>
    </form>
  )
}
