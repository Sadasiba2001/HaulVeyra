import type { RiskLevel } from '@/types/risk'

interface RiskDefinition {
  id: RiskLevel
  label: string
  colorClassName: string
  colorToken: `--risk-${string}`
}

export const RISK_DEFINITIONS: Record<RiskLevel, RiskDefinition> = {
  low: { id: 'low', label: 'Low', colorClassName: 'text-risk-low', colorToken: '--risk-low' },
  moderate: {
    id: 'moderate',
    label: 'Moderate',
    colorClassName: 'text-risk-moderate',
    colorToken: '--risk-moderate',
  },
  high: { id: 'high', label: 'High', colorClassName: 'text-risk-high', colorToken: '--risk-high' },
  severe: {
    id: 'severe',
    label: 'Severe',
    colorClassName: 'text-risk-severe',
    colorToken: '--risk-severe',
  },
  no_travel: {
    id: 'no_travel',
    label: 'No Travel',
    colorClassName: 'text-risk-no-travel',
    colorToken: '--risk-no-travel',
  },
  unknown: {
    id: 'unknown',
    label: 'Unknown',
    colorClassName: 'text-risk-unknown',
    colorToken: '--risk-unknown',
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
