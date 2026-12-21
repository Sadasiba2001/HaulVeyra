import { WorkspaceLayout } from '@/components/layout/workspace-layout'
import { ConnectionStatus } from '@/features/connection/components/connection-status'
import { MapWorkspace } from '@/features/map/components/map-workspace'
import { TripSummaryStrip } from '@/features/routes/components/trip-summary-strip'
import { TripPanel } from '@/features/trip-planner/components/trip-panel'
import { TripPlannerProvider } from '@/features/trip-planner/components/trip-planner-provider'

export function App() {
  return (
    <TripPlannerProvider>
      <WorkspaceLayout panelTitle="Your trip" panel={<TripPanel />} status={<ConnectionStatus />}>
        <MapWorkspace />
        <TripSummaryStrip />
      </WorkspaceLayout>
    </TripPlannerProvider>
  )
}
