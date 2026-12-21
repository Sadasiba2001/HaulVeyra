import { useMemo } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { formatRouteNumber } from '@/features/routes/utils/route-display'
import { useWeatherReader } from '@/features/weather/hooks/use-weather-reader'
import { useCheckpointFocus } from '../hooks/use-checkpoint-focus'
import { useCheckpointRisk } from '../hooks/use-checkpoint-risk'
import { useCorridorLayer } from '../hooks/use-corridor-layer'
import { useMapInteractions } from '../hooks/use-map-interactions'
import { useMapSelection } from '../hooks/use-map-selection'
import { useTripSources } from '../hooks/use-trip-sources'
import type { MapPalette } from '../config/map-palette'
import { listCheckpoints } from '../utils/corridor-mesh'
import type { MapRoute, TripFeatures } from '../utils/trip-features'
import { MapNotice } from './map-notice'

interface TripOverlayProps {
  map: MapInstance
  mapRoutes: MapRoute[]
  features: TripFeatures
  palette: MapPalette
}

export function TripOverlay({ map, mapRoutes, features, palette }: TripOverlayProps) {
  const readWeather = useWeatherReader()
  const checkpoints = useMemo(() => listCheckpoints(mapRoutes), [mapRoutes])
  const readings = useMemo(() => checkpoints.map(readWeather), [checkpoints, readWeather])

  useTripSources(map, features)
  useMapSelection(map)
  useMapInteractions(map)
  useCheckpointRisk(map, checkpoints, readings)
  useCheckpointFocus(map, checkpoints)
  const { isSupported } = useCorridorLayer(map, mapRoutes, readings, palette)
  const missingRoutes = mapRoutes.filter(({ path }) => !path)

  return (
    <>
      {missingRoutes.map(({ route }) => (
        <MapNotice key={route.id}>
          The road line for route {formatRouteNumber(route.id)} could not be drawn. Its checkpoints
          are still shown.
        </MapNotice>
      ))}
      {!isSupported && (
        <MapNotice>This device cannot draw weather shading. Use the checkpoint markers.</MapNotice>
      )}
    </>
  )
}
