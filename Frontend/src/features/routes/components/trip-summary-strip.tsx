import { useUnits } from '@/hooks/use-units'
import { formatAddress, formatDuration, formatPercent, formatZonedTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { useSelectedRoute, useTripAnalysis } from '../hooks/use-trip-analysis'
import { getArrivalTimeZone } from '../utils/route-display'

export function TripSummaryStrip() {
  const analysis = useTripAnalysis()
  const route = useSelectedRoute()
  const units = useUnits()
  const isEditingTrip = useWorkspaceStore((state) => state.isEditingTrip)

  if (!analysis || !route) return null

  const { origin, destination } = analysis
  const arrival = formatZonedTime(route.arrival_time, getArrivalTimeZone(origin, destination))
  const metrics = [
    { label: 'Distance', value: units.format(route.distance_miles, 'distance') },
    { label: 'Driving time', value: formatDuration(route.duration_seconds) },
    { label: `Arrival / ${arrival.zone}`, value: `${arrival.date}, ${arrival.time}` },
    {
      label: 'Forecast coverage',
      value: formatPercent(route.risk_summary.weather_completeness_percent),
      className: 'hidden md:grid',
    },
  ]

  return (
    <section
      aria-label="Selected route summary"
      className={cn(
        'shrink-0 bg-primary px-4 py-3 text-primary-foreground md:px-6 md:py-4 short:hidden',
        isEditingTrip && 'max-md:hidden',
      )}
    >
      {isEditingTrip && (
        <p className="mb-2 text-sm font-bold">
          Previous analysis: {formatAddress(origin.formatted_address)} to{' '}
          {formatAddress(destination.formatted_address)}
        </p>
      )}
      <dl className="flex justify-between gap-3 md:grid md:grid-cols-4 md:gap-0">
        {metrics.map(({ label, value, className }) => (
          <div
            key={label}
            className={cn(
              'grid gap-1 border-primary-foreground/30 md:border-l md:pl-5 md:first:border-l-0 md:first:pl-0',
              className,
            )}
          >
            <dt className="font-mono text-xs uppercase">{label}</dt>
            <dd className="font-heading text-base font-bold whitespace-nowrap md:text-lg xl:text-2xl 2xl:text-3xl">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
