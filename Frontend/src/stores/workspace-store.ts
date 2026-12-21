import { create } from 'zustand'

interface WorkspaceState {
  selectedRouteId: string | null
  isEditingTrip: boolean
  selectRoute: (routeId: string) => void
  editTrip: () => void
  closeEditor: () => void
  showResults: (routeId: string | null) => void
}

export const useWorkspaceStore = create<WorkspaceState>()((set) => ({
  selectedRouteId: null,
  isEditingTrip: true,
  selectRoute: (routeId) => set({ selectedRouteId: routeId }),
  editTrip: () => set({ isEditingTrip: true }),
  closeEditor: () => set({ isEditingTrip: false }),
  showResults: (routeId) => set({ selectedRouteId: routeId, isEditingTrip: false }),
}))
