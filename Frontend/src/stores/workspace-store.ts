import { create } from 'zustand'

interface WorkspaceState {
  selectedRouteId: string | null
  selectedCheckpointId: string | null
  hoveredRouteId: string | null
  isEditingTrip: boolean
  selectRoute: (routeId: string) => void
  selectCheckpoint: (routeId: string, checkpointId: string) => void
  clearCheckpoint: () => void
  hoverRoute: (routeId: string | null) => void
  editTrip: () => void
  closeEditor: () => void
  showResults: (routeId: string | null) => void
}

export const useWorkspaceStore = create<WorkspaceState>()((set) => ({
  selectedRouteId: null,
  selectedCheckpointId: null,
  hoveredRouteId: null,
  isEditingTrip: true,
  selectRoute: (routeId) =>
    set((state) =>
      state.selectedRouteId === routeId
        ? state
        : { selectedRouteId: routeId, selectedCheckpointId: null },
    ),
  selectCheckpoint: (routeId, checkpointId) =>
    set({ selectedRouteId: routeId, selectedCheckpointId: checkpointId }),
  clearCheckpoint: () => set({ selectedCheckpointId: null }),
  hoverRoute: (routeId) => set({ hoveredRouteId: routeId }),
  editTrip: () => set({ isEditingTrip: true }),
  closeEditor: () => set({ isEditingTrip: false }),
  showResults: (routeId) =>
    set({
      selectedRouteId: routeId,
      selectedCheckpointId: null,
      hoveredRouteId: null,
      isEditingTrip: false,
    }),
}))
