import { AttributionList } from '@/components/common/attribution-list'
import { useRecoverFocus } from '@/hooks/use-recover-focus'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { useSelectedRoute, type TripAnalysis } from '../hooks/use-trip-analysis'
import { findFastestRouteIds, getArrivalTimeZone, getRouteStanding } from '../utils/route-display'
import { CheckpointBrowser } from './checkpoint-browser'
import { RecommendationExplanation } from './recommendation-explanation'
import { RouteCard } from './route-card'
import { TripWarnings } from './trip-warnings'

export function RouteComparison({ analysis }: { analysis: TripAnalysis }) {
  const { plan, origin, destination } = analysis
  const selectedRouteId = useWorkspaceStore((state) => state.selectedRouteId)
  const selectRoute = useWorkspaceStore((state) => state.selectRoute)
  const hoverRoute = useWorkspaceStore((state) => state.hoverRoute)
  const selectedRoute = useSelectedRoute()
  const headingRef = useRecoverFocus<HTMLHeadingElement>()
  const fastestRouteIds = findFastestRouteIds(plan.routes)
  const arrivalTimeZone = getArrivalTimeZone(origin, destination)

  return (
    <section aria-labelledby="route-comparison-title" className="grid gap-4">
      <h3 id="route-comparison-title" ref={headingRef} tabIndex={-1} className="text-xl">
        {plan.routes.length > 1 ? 'Compare routes' : 'Available route'}
      </h3>
      <RecommendationExplanation recommendation={plan.recommendation} />
      <TripWarnings plan={plan} />
      <ul className="grid gap-2">
        {plan.routes.map((route) => (
          <RouteCard
            key={route.id}
            route={route}
            standing={getRouteStanding(route, plan.recommendation)}
            isFastest={fastestRouteIds.has(route.id)}
            isSelected={route.id === selectedRouteId}
            isReasonShown={route.recommendation_reason !== plan.recommendation.explanation}
            arrivalTimeZone={arrivalTimeZone}
            onSelect={selectRoute}
            onHover={hoverRoute}
          />
        ))}
      </ul>
      {selectedRoute && (
        <CheckpointBrowser
          key={selectedRoute.id}
          route={selectedRoute}
          timeZone={origin.timezone ?? 'UTC'}
        />
      )}
      <ul aria-label="Limits of this analysis" className="grid gap-1 text-xs text-muted-foreground">
        {plan.limitations.map((limitation) => (
          <li key={limitation}>{limitation}</li>
        ))}
      </ul>
      <AttributionList attributions={plan.attributions} />
    </section>
  )
}
