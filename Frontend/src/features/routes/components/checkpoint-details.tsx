import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '@/components/common/icon-button'
import { Metric } from '@/components/common/metric'
import { RiskBadge } from '@/components/common/risk-badge'
import { useForecastTime } from '@/features/weather/hooks/use-forecast-time'
import { useWeatherReader } from '@/features/weather/hooks/use-weather-reader'
import { useUnits } from '@/hooks/use-units'
import { formatZonedTime } from '@/lib/format'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { Checkpoint, RankedRoute } from '@/types/trip-plan'
import type { WeatherReading } from '@/types/weather'
import type { TripAnalysis } from '../hooks/use-trip-analysis'
import { HAZARD_LABELS, ISSUE_MESSAGES, MEASUREMENTS } from '../utils/weather-display'

interface CheckpointDetailsProps {
  analysis: TripAnalysis
  route: RankedRoute
  checkpoint: Checkpoint
  index: number
}

function MeasurementList({ values }: { values: Omit<WeatherReading, 'risk_level'> }) {
  const units = useUnits()

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      {MEASUREMENTS.map(({ id, label, quantity }) => {
        const value = values[id]
        return (
          <Metric key={id} label={label}>
            {value === null ? 'Unavailable' : units.format(value, quantity)}
          </Metric>
        )
      })}
    </dl>
  )
}

function listArrivalTimes({ origin, destination }: TripAnalysis, arrivalTime: string): string[] {
  const zones = [origin.timezone ?? 'UTC', destination.timezone].filter((zone) => zone !== null)
  const times = zones.map((timeZone) => {
    const { date, time, zone } = formatZonedTime(arrivalTime, timeZone)
    return `${date}, ${time} ${zone}`
  })
  return [...new Set(times)]
}

export function CheckpointDetails({ analysis, route, checkpoint, index }: CheckpointDetailsProps) {
  const selectCheckpoint = useWorkspaceStore((state) => state.selectCheckpoint)
  const units = useUnits()
  const forecastTime = useForecastTime()
  const reading = useWeatherReader()(checkpoint)
  const { risk, weather } = checkpoint
  const previous = route.checkpoints[index - 1]
  const next = route.checkpoints[index + 1]

  return (
    <div className="grid gap-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Metric label="From origin">{units.format(checkpoint.distance_miles, 'distance')}</Metric>
        <Metric label="Estimated arrival">
          {listArrivalTimes(analysis, checkpoint.arrival_time).map((time) => (
            <span
              key={time}
              className="block not-first:font-normal not-first:text-muted-foreground"
            >
              {time}
            </span>
          ))}
        </Metric>
      </dl>

      {forecastTime && (
        <section className="grid gap-2 border-t pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-mono text-xs">
              {forecastTime.date}, {forecastTime.time} {forecastTime.zone}
            </h4>
            <RiskBadge level={reading.risk_level} />
          </div>
          <MeasurementList values={reading} />
        </section>
      )}

      <section className="grid gap-2 border-t pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-mono text-xs">At arrival</h4>
          <RiskBadge level={risk.overall_risk} />
        </div>
        <MeasurementList values={weather} />
        <ul aria-label="Hazards" className="grid gap-1 pt-1 text-[0.8125rem]">
          {risk.hazards.map(
            ({ hazard, risk_level: level, is_raised_by_cargo_weight: isRaisedByCargo }) => (
              <li key={hazard} className="flex items-center justify-between gap-2">
                <span>
                  {HAZARD_LABELS[hazard]}
                  {isRaisedByCargo && ', raised by cargo weight'}
                </span>
                <RiskBadge level={level} />
              </li>
            ),
          )}
        </ul>
        <div className="grid gap-1 text-[0.8125rem] text-muted-foreground">
          {risk.reasons.map((reason) => (
            <p key={reason}>{units.localize(reason)}</p>
          ))}
          {weather.issue && <p>{ISSUE_MESSAGES[weather.issue]}</p>}
        </div>
      </section>

      <div className="flex items-center justify-between border-t pt-2">
        <IconButton
          label="Previous checkpoint"
          icon={ChevronLeft}
          aria-disabled={!previous}
          onClick={() => previous && selectCheckpoint(route.id, previous.id)}
        />
        <p className="font-mono text-xs text-muted-foreground">
          {index + 1} of {route.checkpoints.length}
        </p>
        <IconButton
          label="Next checkpoint"
          icon={ChevronRight}
          aria-disabled={!next}
          onClick={() => next && selectCheckpoint(route.id, next.id)}
        />
      </div>
    </div>
  )
}
