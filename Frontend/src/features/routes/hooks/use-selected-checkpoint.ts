import { useWorkspaceStore } from '@/stores/workspace-store'
import { useSelectedRoute } from './use-trip-analysis'

export function useSelectedCheckpoint() {
  const route = useSelectedRoute()
  const checkpointId = useWorkspaceStore((state) => state.selectedCheckpointId)
  const index = route?.checkpoints.findIndex(({ id }) => id === checkpointId) ?? -1
  const checkpoint = route?.checkpoints[index]
  return route && checkpoint ? { route, checkpoint, index } : null
}
