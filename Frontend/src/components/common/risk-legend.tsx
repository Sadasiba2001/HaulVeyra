import { RISK_LEVELS } from '@/config/risk'
import { cn } from '@/lib/utils'
import { RiskBadge } from './risk-badge'

export function RiskLegend({ className }: { className?: string }) {
  return (
    <ul
      aria-label="Weather risk levels"
      className={cn('flex flex-wrap items-center gap-x-6 gap-y-3', className)}
    >
      {RISK_LEVELS.map((level) => (
        <li key={level} className="flex">
          <RiskBadge level={level} />
        </li>
      ))}
    </ul>
  )
}
