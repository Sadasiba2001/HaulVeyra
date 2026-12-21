import type { ComponentType, SVGProps } from 'react'
import {
  HighRiskSymbol,
  LowRiskSymbol,
  ModerateRiskSymbol,
  NoTravelSymbol,
  SevereRiskSymbol,
  UnknownRiskSymbol,
} from '@/components/common/risk-symbols'
import type { RiskLevel } from '@/types/risk'

interface RiskDefinition {
  id: RiskLevel
  label: string
  colorClassName: string
  Symbol: ComponentType<SVGProps<SVGSVGElement>>
}

export const RISK_DEFINITIONS: Record<RiskLevel, RiskDefinition> = {
  low: { id: 'low', label: 'Low', colorClassName: 'text-risk-low', Symbol: LowRiskSymbol },
  moderate: {
    id: 'moderate',
    label: 'Moderate',
    colorClassName: 'text-risk-moderate',
    Symbol: ModerateRiskSymbol,
  },
  high: { id: 'high', label: 'High', colorClassName: 'text-risk-high', Symbol: HighRiskSymbol },
  severe: {
    id: 'severe',
    label: 'Severe',
    colorClassName: 'text-risk-severe',
    Symbol: SevereRiskSymbol,
  },
  no_travel: {
    id: 'no_travel',
    label: 'No Travel',
    colorClassName: 'text-risk-no-travel',
    Symbol: NoTravelSymbol,
  },
  unknown: {
    id: 'unknown',
    label: 'Unknown',
    colorClassName: 'text-risk-unknown',
    Symbol: UnknownRiskSymbol,
  },
}

export const RISK_LEVELS = [
  'low',
  'moderate',
  'high',
  'severe',
  'no_travel',
  'unknown',
] as const satisfies readonly RiskLevel[]
