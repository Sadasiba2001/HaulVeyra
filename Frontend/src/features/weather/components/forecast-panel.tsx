import { cn } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { RefreshCw } from 'lucide-react'
import { LoadingState } from '@/components/common/loading-state'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useMapStore, type ForecastMode } from '@/stores/map-store'
import { useWeatherTimeline } from '../hooks/use-weather-timeline'
import { ArrivalSummary } from './arrival-summary'
import { ForecastSlider } from './forecast-slider'
import { TimelineProblem } from './timeline-problem'

const MODES: { id: ForecastMode; label: string; description: string }[] = [
  { id: 'arrival', label: 'At arrival', description: 'Weather at each truck ETA' },
  {
    id: 'forecast',
    label: 'Forecast 0–48 h',
    description: 'One hour along every route. The ranking does not change.',
  },
]

export function ForecastPanel() {
  const isEditingTrip = useWorkspaceStore((state) => state.isEditingTrip)
  const mode = useMapStore((state) => state.forecastMode)
  const setForecastMode = useMapStore((state) => state.setForecastMode)
  const timeline = useWeatherTimeline()
  const isPartial = timeline.data !== undefined && timeline.data.coverage_percent < 100

  return (
    <section
      aria-label="Forecast time"
      className={cn(
        'flex shrink-0 flex-col gap-1 border-t bg-card px-4 py-1.5 md:px-6 md:py-2 max-md:[@container(max-height:6rem)]:hidden',
        isEditingTrip && 'max-md:hidden',
      )}
    >
      <div className="flex items-center gap-4">
        <ToggleGroup
          type="single"
          aria-label="Weather time"
          value={mode}
          onValueChange={(value) => {
            const nextMode = MODES.find(({ id }) => id === value)
            if (nextMode) setForecastMode(nextMode.id)
          }}
          className="w-auto gap-4 rounded-none border-0 p-0"
        >
          {MODES.map(({ id, label }) => (
            <ToggleGroupItem
              key={id}
              value={id}
              className="flex-none rounded-none border-b-2 border-transparent px-1 text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:border-primary data-[state=on]:bg-transparent data-[state=on]:text-foreground"
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {mode === 'forecast' && isPartial ? (
          <Button
            type="button"
            variant="ghost"
            aria-label="Load missing weather"
            className="ml-auto"
            disabled={timeline.isFetching}
            onClick={() => void timeline.refetch()}
          >
            <RefreshCw />
            <span className="hidden md:inline">
              {timeline.isFetching ? 'Loading missing weather' : 'Load missing weather'}
            </span>
          </Button>
        ) : (
          <p className="ml-auto hidden text-[0.8125rem] text-muted-foreground md:block">
            {MODES.find(({ id }) => id === mode)?.description}
          </p>
        )}
      </div>
      <div className="flex flex-col justify-center md:min-h-13 short:min-h-0">
        {mode === 'arrival' && <ArrivalSummary />}
        {mode === 'forecast' && timeline.data && <ForecastSlider timeline={timeline.data} />}
        {mode === 'forecast' && timeline.isPending && (
          <LoadingState label="Loading the 48-hour forecast" rows={1} />
        )}
        {mode === 'forecast' && timeline.isLoadingError && (
          <TimelineProblem
            key={timeline.errorUpdatedAt}
            error={timeline.error}
            failedAt={timeline.errorUpdatedAt}
            isRetrying={timeline.isFetching}
            onRetry={() => void timeline.refetch()}
          />
        )}
      </div>
    </section>
  )
}
