import { Route } from 'lucide-react'
import { EmptyState } from '@/components/common/empty-state'
import { RiskLegend } from '@/components/common/risk-legend'

export function MapWorkspace() {
  return (
    <section aria-label="Route map" className="flex min-w-0 flex-1 flex-col bg-card">
      <div className="@container-size grid min-h-0 flex-1 place-items-center p-6">
        <div className="hidden [@container(min-height:8rem)]:block">
          <EmptyState
            icon={Route}
            title="No trip planned yet"
            description="Routes, checkpoints and weather appear here after a trip is analyzed."
          />
        </div>
      </div>
      <div className="hidden p-5 pt-0 md:block">
        <RiskLegend className="justify-between rounded-xl border bg-background px-4 py-3" />
      </div>
    </section>
  )
}
