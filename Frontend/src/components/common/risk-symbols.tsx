import type { ReactNode, SVGProps } from 'react'

type SymbolProps = SVGProps<SVGSVGElement>

const detailStroke = {
  className: 'stroke-risk-symbol-detail',
  strokeWidth: 2,
  strokeLinecap: 'round',
} as const

function SymbolFrame({ children, ...props }: SymbolProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      {children}
    </svg>
  )
}

export function LowRiskSymbol(props: SymbolProps) {
  return (
    <SymbolFrame {...props}>
      <circle cx="8" cy="8" r="6.5" />
    </SymbolFrame>
  )
}

export function ModerateRiskSymbol(props: SymbolProps) {
  return (
    <SymbolFrame {...props}>
      <rect x="2" y="2" width="12" height="12" rx="1.5" />
    </SymbolFrame>
  )
}

export function HighRiskSymbol(props: SymbolProps) {
  return (
    <SymbolFrame {...props}>
      <path d="M8 1.5 15 14H1z" />
    </SymbolFrame>
  )
}

export function SevereRiskSymbol(props: SymbolProps) {
  return (
    <SymbolFrame {...props}>
      <path d="m8 0 8 8-8 8-8-8z" />
      <path d="M8 4.75v3.5M8 11.25v.01" {...detailStroke} />
    </SymbolFrame>
  )
}

export function NoTravelSymbol(props: SymbolProps) {
  return (
    <SymbolFrame {...props}>
      <circle cx="8" cy="8" r="7.5" />
      <path d="M4.75 8h6.5" {...detailStroke} />
    </SymbolFrame>
  )
}

export function UnknownRiskSymbol(props: SymbolProps) {
  return (
    <SymbolFrame {...props}>
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="8" cy="8" r="6.75" />
        <path d="M6.25 6.25a1.8 1.8 0 1 1 2.6 1.6c-.55.3-.85.6-.85 1.2M8 11.4v.01" />
      </g>
    </SymbolFrame>
  )
}
