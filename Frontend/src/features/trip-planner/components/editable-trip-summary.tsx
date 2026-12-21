import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { useUnits } from '@/hooks/use-units'
import { formatAddress, formatZonedTime } from '@/lib/format'
import { cn } from '@/lib/utils'

interface EditableTripSummaryProps {
  analysis: TripAnalysis
  onEdit: () => void
}

export function EditableTripSummary({ analysis, onEdit }: EditableTripSummaryProps) {
  const { origin, destination, plan } = analysis
  const { departure_time, checkpoint_interval_miles: interval, truck } = plan.trip
  const units = useUnits()
  const departure = formatZonedTime(departure_time, origin.timezone ?? 'UTC')
  const stops = [
    { label: 'Origin', markerClassName: 'rounded-full', location: origin },
    { label: 'Destination', markerClassName: '', location: destination },
  ]

  return (
    <section aria-label="Trip summary" className="grid gap-4">
      <dl className="grid gap-2">
        {stops.map(({ label, markerClassName, location }) => (
          <div key={label} className="group relative flex items-start gap-3">
            <dt>
              <span
                aria-hidden="true"
                className="absolute top-5 -bottom-3 left-1.5 w-px bg-input group-last:hidden"
              />
              <span
                aria-hidden="true"
                className={cn('mt-1.5 block size-3.25 border-3 border-foreground', markerClassName)}
              />
              <span className="sr-only">{label}</span>
            </dt>
            <dd className="font-bold">{formatAddress(location.formatted_address)}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-0.5 text-sm text-muted-foreground">
        <p>
          {departure.date}, {departure.time} {departure.zone} /{' '}
          {units.format(truck.cargo_weight_lb, 'weight')}
        </p>
        <p>{units.format(interval, 'distance')} between checkpoints</p>
      </div>
      <Button onClick={onEdit}>
        <Pencil />
        Edit trip
      </Button>
    </section>
  )
}
