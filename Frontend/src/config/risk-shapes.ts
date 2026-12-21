import type { RiskLevel } from '@/types/risk'

interface RiskShape {
  body: string
  detail?: string
  isHollow?: boolean
}

export const RISK_SHAPE_SIZE = 16

function circle(radius: number): string {
  const start = RISK_SHAPE_SIZE / 2 - radius
  return `M${start} 8a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0z`
}

export const RISK_SHAPES: Record<RiskLevel, RiskShape> = {
  low: { body: circle(6.5) },
  moderate: {
    body: 'M3.5 2h9A1.5 1.5 0 0 1 14 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 12.5v-9A1.5 1.5 0 0 1 3.5 2z',
  },
  high: { body: 'M8 1.5 15 14H1z' },
  severe: { body: 'm8 0 8 8-8 8-8-8z', detail: 'M8 4.75v3.5M8 11.25v.01' },
  no_travel: { body: circle(7.5), detail: 'M4.75 8h6.5' },
  unknown: {
    body: circle(6.75),
    detail: 'M6.25 6.25a1.8 1.8 0 1 1 2.6 1.6c-.55.3-.85.6-.85 1.2M8 11.4v.01',
    isHollow: true,
  },
}
