import { RiskBadge } from '@/components/common/risk-badge'
import { Badge } from '@/components/ui/badge'
import { useUnits } from '@/hooks/use-units'
import { formatDuration } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { ExclusionReason, RankedRoute } from '@/types/trip-plan'
import { formatRouteNumber, humanizeRouteIds, type RouteStanding } from '../utils/route-display'
import { RecommendationBadge } from './recommendation-badge'
import { RiskDistributionBar } from './risk-distribution-bar'
import { RouteMetrics } from './route-metrics'

interface RouteCardProps {
  route: RankedRoute
  standing: RouteStanding | null
  isFastest: boolean
  isSelected: boolean
  isReasonShown: boolean
  arrivalTimeZone: string
  onSelect: (routeId: string) => void
  onHover: (routeId: string | null) => void
}

function describeExclusion({ message, checkpoint_count: count }: ExclusionReason): string {
  return `${message} Affects ${count} ${count === 1 ? 'checkpoint' : 'checkpoints'}.`
}

export function RouteCard({
  route,
  standing,
  isFastest,
  isSelected,
  isReasonShown,
  arrivalTimeZone,
  onSelect,
  onHover,
}: RouteCardProps) {
  const { risk_summary: summary } = route
  const number = formatRouteNumber(route.id)
  const units = useUnits()

  return (
    <li
      onMouseEnter={() => onHover(route.id)}
      onMouseLeave={() => onHover(null)}
      className={cn(
        'relative grid gap-3 rounded-xl border bg-card p-3.5 transition-colors has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2 has-[button:focus-visible]:outline-ring',
        isSelected ? 'border-primary bg-card-selected' : 'hover:border-input',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="button"
          aria-pressed={isSelected}
          aria-label={`Select route ${number}`}
          onClick={() => onSelect(route.id)}
          className="font-mono text-sm outline-none after:absolute after:inset-0 after:rounded-xl"
        >
          {number}
        </button>
        {standing && <RecommendationBadge standing={standing} />}
        {isFastest && <Badge>Fastest</Badge>}
        <RiskBadge level={summary.overall_risk} className="ml-auto" />
      </div>
      <p className="flex items-baseline gap-4">
        <span className="font-heading text-xl font-bold">
          {formatDuration(route.duration_seconds)}
        </span>
        <span>{units.format(route.distance_miles, 'distance')}</span>
      </p>
      {isSelected && <RouteMetrics route={route} arrivalTimeZone={arrivalTimeZone} />}
      <RiskDistributionBar distribution={summary.risk_distribution} />
      <div className="grid gap-1 text-[0.8125rem] text-muted-foreground empty:hidden">
        {isReasonShown && <p>{units.localize(humanizeRouteIds(route.recommendation_reason))}</p>}
        {summary.exclusion_reasons.map((reason) => (
          <p key={reason.code}>{describeExclusion(reason)}</p>
        ))}
      </div>
    </li>
  )
}
