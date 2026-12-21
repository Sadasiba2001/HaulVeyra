import { useEffect, useMemo, useState } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useMapStore } from '@/stores/map-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { WeatherReading } from '@/types/weather'
import type { MapPalette } from '../config/map-palette'
import { CorridorLayer } from '../layers/corridor-layer'
import { LOWEST_TRIP_LAYER } from '../layers/trip-layers'
import { canRenderToHalfFloat } from '../layers/webgl'
import { paintCorridor } from '../utils/corridor-colors'
import { createCorridorMesh } from '../utils/corridor-mesh'
import type { MapRoute } from '../utils/trip-features'

const PIECE_MILES = [5, 1]
const ALTERNATIVE_PRIORITY = 0.02
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

export function useCorridorLayer(
  map: MapInstance,
  mapRoutes: MapRoute[],
  readings: WeatherReading[],
  palette: MapPalette,
) {
  const [layer] = useState(() => new CorridorLayer())
  const [isSupported] = useState(() => canRenderToHalfFloat(map.painter.context.gl))
  const weatherLayer = useMapStore((state) => state.weatherLayer)
  const isWeatherVisible = useMapStore((state) => state.isWeatherVisible)
  const areAlternativesVisible = useMapStore((state) => state.areAlternativesVisible)
  const selectedRouteId = useWorkspaceStore((state) => state.selectedRouteId)
  const isMotionReduced = useMediaQuery(REDUCED_MOTION_QUERY)
  const meshes = useMemo(
    () => PIECE_MILES.map((miles) => createCorridorMesh(mapRoutes, miles)),
    [mapRoutes],
  )

  useEffect(() => {
    if (!isSupported) return
    map.addLayer(layer, LOWEST_TRIP_LAYER)
    return () => {
      if (map.style) map.removeLayer(layer.id)
    }
  }, [map, layer, isSupported])

  useEffect(() => layer.setMeshes(meshes, PIECE_MILES), [layer, meshes])

  useEffect(() => {
    const alternativePriority = areAlternativesVisible ? ALTERNATIVE_PRIORITY : 0
    layer.setPriorities(
      meshes.map(({ pieces }) =>
        Float32Array.from(pieces, ({ routeId }) =>
          routeId === selectedRouteId ? 1 : alternativePriority,
        ),
      ),
    )
  }, [layer, meshes, selectedRouteId, areAlternativesVisible])

  useEffect(() => {
    layer.setColors(
      meshes.map(({ pieces }) => paintCorridor(pieces, readings, weatherLayer, palette)),
      !isMotionReduced,
    )
  }, [layer, meshes, readings, weatherLayer, palette, isMotionReduced])

  useEffect(() => layer.setVisible(isWeatherVisible), [layer, isWeatherVisible])

  return { isSupported }
}
