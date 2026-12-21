import { useUnits } from '@/hooks/use-units'
import type { Recommendation } from '@/types/trip-plan'
import { formatRouteNumber, humanizeRouteIds } from '../utils/route-display'

const UNAVAILABLE_RECOMMENDATIONS = {
  do_not_travel: {
    title: 'Do not travel',
    advice: 'Edit the trip to compare another departure time.',
  },
  insufficient_weather_data: {
    title: 'No route can be recommended',
    advice: 'Check again in about a minute, or edit the trip to use wider checkpoint spacing.',
  },
} as const

export function RecommendationExplanation({ recommendation }: { recommendation: Recommendation }) {
  const {
    outcome,
    route_id: routeId,
    explanation,
    provisional_reason: provisional,
  } = recommendation
  const units = useUnits()
  const unavailable = outcome === 'recommended' ? null : UNAVAILABLE_RECOMMENDATIONS[outcome]

  return (
    <section className="grid gap-1.5 text-sm" aria-label="Recommendation">
      <h4 className="font-mono text-xs font-normal text-accent-text uppercase">
        {unavailable?.title ?? `Why route ${formatRouteNumber(routeId ?? '')}?`}
      </h4>
      <p>{units.localize(humanizeRouteIds(explanation))}</p>
      {provisional && <p className="text-muted-foreground">{humanizeRouteIds(provisional)}</p>}
      {unavailable && <p className="text-muted-foreground">{unavailable.advice}</p>}
    </section>
  )
}
