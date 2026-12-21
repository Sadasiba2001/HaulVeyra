import type { ReactNode } from 'react'

interface MetricProps {
  label: string
  children: ReactNode
}

export function Metric({ label, children }: MetricProps) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="text-sm font-bold">{children}</dd>
    </div>
  )
}
