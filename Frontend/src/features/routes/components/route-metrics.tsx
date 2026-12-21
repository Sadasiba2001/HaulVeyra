import { useUnits } from '@/hooks/use-units'
import { formatZonedTime } from '@/lib/format'
import type { RiskLevel } from '@/types/risk'
import type { RankedRoute } from '@/types/trip-plan'
import { getRiskMiles } from '../utils/route-display'
import { Metric } from '@/components/common/metric'
import { WeatherCoverage } from './weather-coverage'

interface RouteMetricsProps {
  route: RankedRoute
  arrivalTimeZone: string
}

export function RouteMetrics({ route, arrivalTimeZone }: RouteMetricsProps) {
  const units = useUnits()
  const formatRiskDistance = (level: RiskLevel) => {
    const miles = getRiskMiles(route.risk_summary, level)
    return miles === null ? 'Unavailable' : units.format(miles, 'distance')
  }
  const arrival = formatZonedTime(route.arrival_time, arrivalTimeZone)

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      <Metric label="Estimated arrival">
        {arrival.date}, {arrival.time} {arrival.zone}
      </Metric>
      <WeatherCoverage summary={route.risk_summary} />
      <Metric label="Severe risk">{formatRiskDistance('severe')}</Metric>
      <Metric label="High risk">{formatRiskDistance('high')}</Metric>
    </dl>
  )
}
