import { RiskSymbol } from '@/components/common/risk-symbols'
import { RISK_DEFINITIONS, RISK_LEVELS } from '@/config/risk'
import { useUnits } from '@/hooks/use-units'
import { cn } from '@/lib/utils'
import type { RiskExposure } from '@/types/trip-plan'

export function RiskDistributionBar({ distribution }: { distribution: RiskExposure[] }) {
  const units = useUnits()
  const segments = RISK_LEVELS.flatMap((level) => {
    const miles = distribution.find(({ risk_level }) => risk_level === level)?.miles ?? 0
    return miles > 0 ? [{ ...RISK_DEFINITIONS[level], miles }] : []
  })

  if (segments.length === 0) {
    return (
      <p className="text-[0.8125rem] text-muted-foreground">Risk by distance is unavailable.</p>
    )
  }

  return (
    <div className="grid gap-2">
      <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {segments.map(({ id, colorClassName, miles }) => (
          <span
            key={id}
            className={cn('min-w-1 basis-0 bg-current', colorClassName)}
            style={{ flexGrow: miles }}
          />
        ))}
      </div>
      <ul
        aria-label="Weather risk by distance"
        className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]"
      >
        {segments.map(({ id, label, colorClassName, miles }) => (
          <li key={id} className="flex items-center gap-1.5">
            <RiskSymbol level={id} className={cn('size-3', colorClassName)} />
            {label} {units.format(miles, 'distance')}
          </li>
        ))}
      </ul>
    </div>
  )
}
