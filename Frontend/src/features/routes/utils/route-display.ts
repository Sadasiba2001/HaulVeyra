import type { SelectedLocation } from '@/types/location'
import type { RiskLevel } from '@/types/risk'
import type { RankedRoute, Recommendation, RouteRiskSummary } from '@/types/trip-plan'

export type RouteStanding = 'recommended' | 'provisional' | 'excluded' | 'incomplete_weather'

const ROUTE_ID_PATTERN = /\broute-(\d+)\b/g

export function formatRouteNumber(routeId: string): string {
  return routeId.replace(ROUTE_ID_PATTERN, (_, number: string) => number.padStart(2, '0'))
}

export function humanizeRouteIds(text: string): string {
  return text
    .replace(ROUTE_ID_PATTERN, (routeId) => `route ${formatRouteNumber(routeId)}`)
    .replace(/^route/, 'Route')
}

export function getRiskMiles(summary: RouteRiskSummary, level: RiskLevel): number | null {
  return summary.risk_distribution.find(({ risk_level }) => risk_level === level)?.miles ?? null
}

export function getRouteStanding(
  route: RankedRoute,
  recommendation: Recommendation,
): RouteStanding | null {
  if (route.risk_summary.eligibility === 'no_travel') return 'excluded'
  if (route.risk_summary.eligibility === 'incomplete_weather') return 'incomplete_weather'
  if (route.id !== recommendation.route_id) return null
  return recommendation.is_provisional ? 'provisional' : 'recommended'
}

export function findFastestRouteIds(routes: RankedRoute[]): Set<string> {
  if (routes.length < 2) return new Set()

  const toMinutes = (route: RankedRoute) => Math.round(route.duration_seconds / 60)
  const shortestMinutes = Math.min(...routes.map(toMinutes))
  return new Set(routes.filter((route) => toMinutes(route) === shortestMinutes).map(({ id }) => id))
}

export function getArrivalTimeZone(
  origin: SelectedLocation,
  destination: SelectedLocation,
): string {
  return destination.timezone ?? origin.timezone ?? 'UTC'
}
