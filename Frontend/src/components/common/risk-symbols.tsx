import type { SVGProps } from 'react'
import { RISK_SHAPES, RISK_SHAPE_SIZE } from '@/config/risk-shapes'
import type { RiskLevel } from '@/types/risk'

interface RiskSymbolProps extends SVGProps<SVGSVGElement> {
  level: RiskLevel
}

export function RiskSymbol({ level, ...props }: RiskSymbolProps) {
  const { body, detail, isHollow } = RISK_SHAPES[level]

  return (
    <svg
      viewBox={`0 0 ${RISK_SHAPE_SIZE} ${RISK_SHAPE_SIZE}`}
      overflow="visible"
      aria-hidden="true"
      strokeLinecap="round"
      {...props}
    >
      <path
        d={body}
        className={isHollow ? 'fill-none stroke-current' : 'fill-current stroke-risk-outline'}
        strokeWidth={isHollow ? 1.5 : 1}
      />
      {detail && (
        <path
          d={detail}
          className={isHollow ? 'fill-none stroke-current' : 'fill-none stroke-risk-symbol-detail'}
          strokeWidth={isHollow ? 1.5 : 2}
        />
      )}
    </svg>
  )
}
