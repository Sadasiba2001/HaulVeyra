import { lazy, Suspense } from 'react'
import { MapIcon, Route } from 'lucide-react'
import { AttributionList } from '@/components/common/attribution-list'
import { EmptyState } from '@/components/common/empty-state'
import { ErrorBoundary } from '@/components/common/error-boundary'
import { LoadingState } from '@/components/common/loading-state'
import { CheckpointPanel } from '@/features/routes/components/checkpoint-panel'
import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { ForecastPanel } from '@/features/weather/components/forecast-panel'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { MAP_ATTRIBUTIONS } from '../config/map-config'

const MapCanvas = lazy(() =>
  import('./map-canvas').then((module) => ({ default: module.MapCanvas })),
)

const NO_TRIP = {
  icon: Route,
  title: 'No trip planned yet',
  description:
    'Enter your trip, or click the map to set the origin and destination. Then compare truck routes by weather risk and travel time.',
}

const MAP_FAILED = {
  icon: MapIcon,
  title: 'The map could not be loaded',
  description: 'Reload the page to try again. You can still use the lists in the trip panel.',
}

export function MapWorkspace() {
  const hasAnalysis = useTripAnalysis() !== undefined
  const isPickerOpen = useLocationPickerStore(({ pickingEnd, point }) =>
    Boolean(pickingEnd ?? point),
  )

  return (
    <section
      aria-label="Route map"
      className="@container-size flex min-h-0 min-w-0 flex-1 flex-col bg-card"
    >
      <div className="@container-size relative isolate min-h-0 flex-1 overflow-hidden">
        <ErrorBoundary
          fallback={
            <div className="grid h-full place-items-center p-6">
              <EmptyState {...MAP_FAILED} />
            </div>
          }
        >
          <Suspense
            fallback={
              <div className="p-4">
                <LoadingState label="Loading the map" rows={1} />
              </div>
            }
          >
            <MapCanvas />
          </Suspense>
        </ErrorBoundary>
        {!hasAnalysis && !isPickerOpen && (
          <div className="pointer-events-none absolute inset-x-0 bottom-9 hidden justify-center px-4 md:[@container(min-height:12rem)]:flex">
            <div className="rounded-xl border bg-background px-5 py-4">
              <EmptyState {...NO_TRIP} />
            </div>
          </div>
        )}
        <AttributionList
          label="Map credits"
          attributions={MAP_ATTRIBUTIONS}
          className="absolute right-0 bottom-0 max-w-full justify-end gap-x-2 bg-background/90 px-2 text-[0.6875rem] md:flex-nowrap md:bg-background md:text-xs"
        />
        <CheckpointPanel />
      </div>
      {hasAnalysis && <ForecastPanel />}
    </section>
  )
}
