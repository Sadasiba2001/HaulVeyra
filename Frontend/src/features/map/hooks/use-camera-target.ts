import { useEffect } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { useMapStore } from '@/stores/map-store'
import { moveToTarget } from '../utils/camera'

export function useCameraTarget(map: MapInstance) {
  const target = useMapStore((state) => state.cameraTarget)

  useEffect(() => {
    if (target) moveToTarget(map, target)
  }, [map, target])
}
