import { Badge } from '@/components/ui/badge'
import { RISK_DEFINITIONS } from '@/config/risk'
import type { RiskLevel } from '@/types/risk'
import { RiskSymbol } from './risk-symbols'

interface RiskBadgeProps {
  level: RiskLevel
  className?: string
}

export function RiskBadge({ level, className }: RiskBadgeProps) {
  const { label, colorClassName } = RISK_DEFINITIONS[level]

  return (
    <Badge variant="plain" className={className}>
      <RiskSymbol level={level} className={colorClassName} />
      {label}
    </Badge>
  )
}
