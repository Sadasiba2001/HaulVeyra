import { useEffect } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { useMapStore } from '@/stores/map-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { MapStateKey } from '../layers/map-state'
import { CHECKPOINT_LAYERS, RISK_LINE_LAYERS } from '../layers/trip-layers'

function useMapState(map: MapInstance, key: MapStateKey, value: string | boolean) {
  useEffect(() => {
    map.setGlobalStateProperty(key, value)
  }, [map, key, value])
}

function useLayerVisibility(map: MapInstance, layers: string[], isVisible: boolean) {
  useEffect(() => {
    for (const layer of layers) {
      map.setLayoutProperty(layer, 'visibility', isVisible ? 'visible' : 'none')
    }
  }, [map, layers, isVisible])
}

export function useMapSelection(map: MapInstance) {
  const selectedRouteId = useWorkspaceStore((state) => state.selectedRouteId)
  const hoveredRouteId = useWorkspaceStore((state) => state.hoveredRouteId)
  const selectedCheckpointId = useWorkspaceStore((state) => state.selectedCheckpointId)
  const areAlternativesVisible = useMapStore((state) => state.areAlternativesVisible)
  const areCheckpointsVisible = useMapStore((state) => state.areCheckpointsVisible)
  const isRiskLineVisible = useMapStore((state) => state.isRiskLineVisible)

  useMapState(map, 'selectedRouteId', selectedRouteId ?? '')
  useMapState(map, 'hoveredRouteId', hoveredRouteId ?? '')
  useMapState(map, 'selectedCheckpointId', selectedCheckpointId ?? '')
  useMapState(map, 'areAlternativesVisible', areAlternativesVisible)
  useLayerVisibility(map, CHECKPOINT_LAYERS, areCheckpointsVisible)
  useLayerVisibility(map, RISK_LINE_LAYERS, isRiskLineVisible)
}
