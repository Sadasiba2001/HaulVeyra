import { TriangleAlert } from 'lucide-react'
import type { TripPlan } from '@/types/trip-plan'
import { formatRouteNumber, humanizeRouteIds } from '../utils/route-display'

export function TripWarnings({ plan }: { plan: TripPlan }) {
  const warnings = [
    ...plan.warnings
      .filter((warning) => warning !== plan.recommendation.provisional_reason)
      .map(humanizeRouteIds),
    ...plan.failed_routes.map(
      ({ route_id, reason }) =>
        `Route ${formatRouteNumber(route_id)} could not be analyzed. ${reason}`,
    ),
  ]

  if (warnings.length === 0) return null

  return (
    <ul aria-label="Trip warnings" className="grid gap-2 text-sm">
      {warnings.map((warning) => (
        <li key={warning} className="flex gap-2">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
          {warning}
        </li>
      ))}
    </ul>
  )
}
