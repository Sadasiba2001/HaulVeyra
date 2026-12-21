import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { useWorkspaceStore } from '@/stores/workspace-store'

export function useIsPlanningTrip() {
  const analysis = useTripAnalysis()
  const isEditingTrip = useWorkspaceStore((state) => state.isEditingTrip)
  return !analysis || isEditingTrip
}
