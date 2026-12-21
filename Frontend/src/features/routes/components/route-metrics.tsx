import { formatMiles, formatZonedTime } from '@/lib/format'
import type { RankedRoute } from '@/types/trip-plan'
import { getRiskMiles } from '../utils/route-display'
import { Metric } from '@/components/common/metric'
import { WeatherCoverage } from './weather-coverage'

interface RouteMetricsProps {
  route: RankedRoute
  arrivalTimeZone: string
}

function formatOptionalMiles(miles: number | null): string {
  return miles === null ? 'Unavailable' : formatMiles(miles)
}

export function RouteMetrics({ route, arrivalTimeZone }: RouteMetricsProps) {
  const arrival = formatZonedTime(route.arrival_time, arrivalTimeZone)

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      <Metric label="Estimated arrival">
        {arrival.date}, {arrival.time} {arrival.zone}
      </Metric>
      <WeatherCoverage summary={route.risk_summary} />
      <Metric label="Severe risk">
        {formatOptionalMiles(getRiskMiles(route.risk_summary, 'severe'))}
      </Metric>
      <Metric label="High risk">
        {formatOptionalMiles(getRiskMiles(route.risk_summary, 'high'))}
      </Metric>
    </dl>
  )
}
