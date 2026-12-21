import { Badge } from '@/components/ui/badge'
import { RISK_DEFINITIONS } from '@/config/risk'
import type { RiskLevel } from '@/types/risk'

interface RiskBadgeProps {
  level: RiskLevel
  className?: string
}

export function RiskBadge({ level, className }: RiskBadgeProps) {
  const { label, colorClassName, Symbol } = RISK_DEFINITIONS[level]

  return (
    <Badge variant="plain" className={className}>
      <Symbol className={colorClassName} />
      {label}
    </Badge>
  )
}
