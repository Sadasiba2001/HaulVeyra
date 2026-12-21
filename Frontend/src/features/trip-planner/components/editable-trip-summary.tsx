import { CircleDot, MapPin, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { formatAddress, formatPounds, formatZonedTime } from '@/lib/format'

interface EditableTripSummaryProps {
  analysis: TripAnalysis
  onEdit: () => void
}

export function EditableTripSummary({ analysis, onEdit }: EditableTripSummaryProps) {
  const { origin, destination, plan } = analysis
  const { departure_time, checkpoint_interval_miles: interval, truck } = plan.trip
  const departure = formatZonedTime(departure_time, origin.timezone ?? 'UTC')
  const stops = [
    { label: 'Origin', icon: CircleDot, location: origin },
    { label: 'Destination', icon: MapPin, location: destination },
  ]

  return (
    <section aria-label="Trip summary" className="grid gap-4">
      <dl className="grid gap-2">
        {stops.map(({ label, icon: Icon, location }) => (
          <div key={label} className="flex items-start gap-2.5">
            <dt>
              <Icon aria-hidden="true" className="mt-1 size-4" />
              <span className="sr-only">{label}</span>
            </dt>
            <dd className="font-bold">{formatAddress(location.formatted_address)}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-0.5 text-sm text-muted-foreground">
        <p>
          {departure.date}, {departure.time} {departure.zone} /{' '}
          {formatPounds(truck.cargo_weight_lb)}
        </p>
        <p>{interval} mi between checkpoints</p>
      </div>
      <Button onClick={onEdit}>
        <Pencil />
        Edit trip
      </Button>
    </section>
  )
}
