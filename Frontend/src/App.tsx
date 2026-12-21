import { WorkspaceLayout } from '@/components/layout/workspace-layout'
import { ConnectionStatus } from '@/features/connection/components/connection-status'
import { MapWorkspace } from '@/features/map/components/map-workspace'
import { TripTitle } from '@/features/routes/components/trip-title'
import { ThemeToggle } from '@/components/common/theme-toggle'
import { UnitToggle } from '@/components/common/unit-toggle'
import { useMapStore } from '@/stores/map-store'
import { TripSummaryStrip } from '@/features/routes/components/trip-summary-strip'
import { TripPanel } from '@/features/trip-planner/components/trip-panel'
import { TripPanelActions } from '@/features/trip-planner/components/trip-panel-actions'
import { TripPlannerProvider } from '@/features/trip-planner/components/trip-planner-provider'

export function App() {
  const isMapExpanded = useMapStore((state) => state.isExpanded)

  return (
    <TripPlannerProvider>
      <WorkspaceLayout
        panelTitle="Your trip"
        panel={<TripPanel />}
        panelActions={<TripPanelActions />}
        status={
          <>
            <TripTitle />
            <ConnectionStatus />
            <UnitToggle />
            <ThemeToggle />
          </>
        }
        isPanelHidden={isMapExpanded}
      >
        <MapWorkspace />
        <TripSummaryStrip />
      </WorkspaceLayout>
    </TripPlannerProvider>
  )
}
