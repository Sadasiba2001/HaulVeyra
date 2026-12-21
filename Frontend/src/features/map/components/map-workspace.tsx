import { MapIcon, Route } from 'lucide-react'
import { EmptyState } from '@/components/common/empty-state'
import { RiskLegend } from '@/components/common/risk-legend'
import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'

const NO_TRIP = {
  icon: Route,
  title: 'No trip planned yet',
  description: 'Enter your trip to compare truck routes by weather risk and travel time.',
}

const MAP_UNAVAILABLE = {
  icon: MapIcon,
  title: 'The map is not available yet',
  description: 'Compare the analyzed routes in the trip panel.',
}

export function MapWorkspace() {
  const hasAnalysis = useTripAnalysis() !== undefined

  return (
    <section aria-label="Route map" className="flex min-h-0 min-w-0 flex-1 flex-col bg-card">
      <div className="@container-size grid min-h-0 flex-1 place-items-center p-6">
        <div className="hidden [@container(min-height:8rem)]:block">
          <EmptyState {...(hasAnalysis ? MAP_UNAVAILABLE : NO_TRIP)} />
        </div>
      </div>
      <div className="hidden p-5 pt-0 md:block">
        <RiskLegend className="justify-between rounded-xl border bg-background px-4 py-3" />
      </div>
    </section>
  )
}
