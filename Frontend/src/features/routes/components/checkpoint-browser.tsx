import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { RiskBadge } from '@/components/common/risk-badge'
import { Button } from '@/components/ui/button'
import { useUnits } from '@/hooks/use-units'
import { formatZonedTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { RankedRoute } from '@/types/trip-plan'
import { formatRouteNumber } from '../utils/route-display'
import { HAZARD_LABELS } from '../utils/weather-display'

interface CheckpointBrowserProps {
  route: RankedRoute
  timeZone: string
}

const ROW_CLASS_NAME =
  'flex min-h-11 w-full items-center gap-3 px-3 py-1.5 text-left text-[0.8125rem] -outline-offset-2 transition-colors hover:bg-muted aria-pressed:bg-muted'

export function CheckpointBrowser({ route, timeZone }: CheckpointBrowserProps) {
  const [isListOpen, setIsListOpen] = useState(false)
  const selectedCheckpointId = useWorkspaceStore((state) => state.selectedCheckpointId)
  const selectCheckpoint = useWorkspaceStore((state) => state.selectCheckpoint)
  const units = useUnits()
  const headingId = `${route.id}-checkpoints`
  const sections = route.risk_summary.hazardous_sections

  const formatTime = (instant: string) => {
    const { date, time, zone } = formatZonedTime(instant, timeZone)
    return `${date}, ${time} ${zone}`
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h3 id={headingId} className="text-base">
        Checkpoints on route {formatRouteNumber(route.id)}
      </h3>
      {sections.length > 0 && (
        <ul
          aria-label="Hazardous sections"
          className="max-h-90 divide-y overflow-y-auto rounded-xl border"
        >
          {sections.map((section) => (
            <li key={section.start_checkpoint_id}>
              <button
                type="button"
                aria-pressed={section.start_checkpoint_id === selectedCheckpointId}
                onClick={() => selectCheckpoint(route.id, section.start_checkpoint_id)}
                className={cn(ROW_CLASS_NAME, 'justify-between')}
              >
                <span className="grid">
                  <span className="font-bold">
                    {section.hazards.map((hazard) => HAZARD_LABELS[hazard]).join(', ')} for{' '}
                    {units.format(section.length_miles, 'distance')}
                  </span>
                  <span className="text-muted-foreground">
                    From {units.format(section.start_mile, 'distance')},{' '}
                    {formatTime(section.start_time)}
                  </span>
                </span>
                <RiskBadge level={section.risk_level} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        aria-expanded={isListOpen}
        onClick={() => setIsListOpen((isOpen) => !isOpen)}
      >
        {isListOpen ? 'Hide checkpoints' : `List all ${route.checkpoints.length} checkpoints`}
        <ChevronDown className={cn('transition-transform', isListOpen && 'rotate-180')} />
      </Button>
      {isListOpen && (
        <ol
          aria-label="All checkpoints"
          className="max-h-90 divide-y overflow-y-auto rounded-xl border"
        >
          {route.checkpoints.map((checkpoint) => (
            <li
              key={checkpoint.id}
              className="[contain-intrinsic-size:auto_3.25rem] [content-visibility:auto]"
            >
              <button
                type="button"
                aria-pressed={checkpoint.id === selectedCheckpointId}
                onClick={() => selectCheckpoint(route.id, checkpoint.id)}
                className={ROW_CLASS_NAME}
              >
                <span className="w-7 font-mono">{checkpoint.sequence}</span>
                <span className="grid flex-1">
                  <span>{units.format(checkpoint.distance_miles, 'distance')}</span>
                  <span className="text-muted-foreground">
                    {formatTime(checkpoint.arrival_time)}
                  </span>
                </span>
                <RiskBadge level={checkpoint.risk.overall_risk} />
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
