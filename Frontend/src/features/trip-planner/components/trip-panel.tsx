import { RefreshCw } from 'lucide-react'
import { RiskLegend } from '@/components/common/risk-legend'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { RouteComparison } from '@/features/routes/components/route-comparison'
import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { useTripPlanning } from '../hooks/trip-planning-context'
import { useIsPlanningTrip } from '../hooks/use-is-planning-trip'
import { EditableTripSummary } from './editable-trip-summary'
import { TripPlanningForm } from './trip-planning-form'

export function TripPanel() {
  const analysis = useTripAnalysis()
  const isPlanning = useIsPlanningTrip()
  const editTrip = useWorkspaceStore((state) => state.editTrip)
  const closeEditor = useWorkspaceStore((state) => state.closeEditor)
  const { analyze } = useTripPlanning()

  const checkAgain = () => {
    editTrip()
    analyze()
  }

  if (!analysis || isPlanning) {
    return (
      <>
        <TripPlanningForm onKeepResults={analysis && closeEditor} />
        <RiskLegend className="border-t pt-5 md:hidden" />
      </>
    )
  }

  return (
    <>
      <EditableTripSummary analysis={analysis} onEdit={editTrip} />
      {analysis.plan.analysis_status === 'partial' && (
        <Button variant="outline" onClick={checkAgain}>
          <RefreshCw />
          Check missing data again
        </Button>
      )}
      <Separator />
      <RouteComparison analysis={analysis} />
    </>
  )
}
