import { RiskBadge } from '@/components/common/risk-badge'
import { useSelectedCheckpoint } from '@/features/routes/hooks/use-selected-checkpoint'
import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { formatZonedTime } from '@/lib/format'

export function ArrivalSummary() {
  const timeZone = useTripAnalysis()?.origin.timezone ?? 'UTC'
  const selection = useSelectedCheckpoint()

  if (!selection) {
    return (
      <p className="hidden text-sm text-muted-foreground md:block short:hidden">
        Weather when the truck reaches each marker.
      </p>
    )
  }

  const { checkpoint } = selection
  const arrival = formatZonedTime(checkpoint.arrival_time, timeZone)

  return (
    <div className="flex min-h-10 flex-wrap items-center gap-x-6 gap-y-1">
      <p className="font-heading font-bold">Checkpoint {checkpoint.sequence}</p>
      <p className="font-mono text-sm">
        ETA {arrival.date}, {arrival.time} {arrival.zone}
      </p>
      <RiskBadge level={checkpoint.risk.overall_risk} />
    </div>
  )
}
