import { useEffect } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { TABLET_QUERY } from '@/config/breakpoints'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { Checkpoint } from '@/types/trip-plan'
import { revealPosition } from '../utils/camera'

export function useCheckpointFocus(map: MapInstance, checkpoints: Checkpoint[]) {
  const selectedId = useWorkspaceStore((state) => state.selectedCheckpointId)

  useEffect(() => {
    const checkpoint = checkpoints.find(({ id }) => id === selectedId)
    if (!checkpoint) return
    const hasSidePanel = window.matchMedia(TABLET_QUERY).matches
    revealPosition(map, [checkpoint.longitude, checkpoint.latitude], hasSidePanel)
  }, [map, checkpoints, selectedId])
}
