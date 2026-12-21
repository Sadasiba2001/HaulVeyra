import { useUnits } from '@/hooks/use-units'
import { formatPercent } from '@/lib/format'
import type { RouteRiskSummary } from '@/types/trip-plan'
import { Metric } from '@/components/common/metric'

export function WeatherCoverage({ summary }: { summary: RouteRiskSummary }) {
  const units = useUnits()
  const { weather_completeness_percent: percent, incomplete_weather_miles: missingMiles } = summary

  return (
    <Metric label="Forecast coverage">
      {formatPercent(percent)}
      {missingMiles > 0 && (
        <span className="block text-[0.8125rem] font-normal text-muted-foreground">
          {units.format(missingMiles, 'distance')} incomplete
        </span>
      )}
    </Metric>
  )
}
