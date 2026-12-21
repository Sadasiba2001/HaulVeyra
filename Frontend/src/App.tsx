import { WorkspaceLayout } from '@/components/layout/workspace-layout'
import { ConnectionStatus } from '@/features/connection/components/connection-status'
import { MapWorkspace } from '@/features/map/components/map-workspace'
import { TripPanel } from '@/features/trip-planner/components/trip-panel'
import { TripSettingsProvider } from '@/features/trip-planner/components/trip-settings-provider'

export function App() {
  return (
    <TripSettingsProvider>
      <WorkspaceLayout panelTitle="Your trip" panel={<TripPanel />} status={<ConnectionStatus />}>
        <MapWorkspace />
      </WorkspaceLayout>
    </TripSettingsProvider>
  )
}
