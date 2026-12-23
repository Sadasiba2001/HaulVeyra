import { useState } from 'react'
import type { Map as MapInstance, VectorTileSource } from 'maplibre-gl'
import { MapIcon } from 'lucide-react'
import { EmptyState } from '@/components/common/empty-state'
import { Button } from '@/components/ui/button'
import { useTripAnalysis, type TripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { useIsTripOutdated } from '@/features/trip-planner/hooks/use-is-trip-outdated'
import { WeatherLayerSelector } from '@/features/weather/components/weather-layer-selector'
import { WeatherLegend } from '@/features/weather/components/weather-legend'
import { BASEMAP_SOURCE_ID, BASEMAP_TILES_URL } from '../config/map-config'
import { useCameraTarget } from '../hooks/use-camera-target'
import { useMapInstance } from '../hooks/use-map-instance'
import { useMapInteractions } from '../hooks/use-map-interactions'
import { useMapPalette } from '../hooks/use-map-palette'
import { useMapTheme } from '../hooks/use-map-theme'
import { useTripFeatures } from '../hooks/use-trip-features'
import { LocationPicker } from './location-picker'
import { MapControls } from './map-controls'
import { MapNotice } from './map-notice'
import { TripOverlay } from './trip-overlay'

const UNSUPPORTED = {
  icon: MapIcon,
  title: 'The map cannot be shown',
  description: 'This browser does not support WebGL 2. Use the lists in the trip panel instead.',
}

function MapSurface({ map, analysis }: { map: MapInstance; analysis: TripAnalysis | undefined }) {
  const palette = useMapPalette()
  useMapTheme(map, palette)
  useMapInteractions(map)
  useCameraTarget(map)

  return (
    <>
      <LocationPicker map={map} />
      {analysis ? (
        <TripSurface map={map} analysis={analysis} palette={palette} />
      ) : (
        <div className="absolute top-3 right-3">
          <MapControls map={map} tripBounds={null} />
        </div>
      )}
    </>
  )
}

interface TripSurfaceProps {
  map: MapInstance
  analysis: TripAnalysis
  palette: ReturnType<typeof useMapPalette>
}

function TripSurface({ map, analysis, palette }: TripSurfaceProps) {
  const { mapRoutes, features } = useTripFeatures(analysis)
  const isOutdated = useIsTripOutdated()

  return (
    <>
      <div className="flex min-h-0 items-start justify-between gap-2">
        <div className="grid min-w-0 gap-2">
          <WeatherLayerSelector className="pointer-events-auto w-fit max-md:[@container(max-height:14rem)]:hidden" />
          {isOutdated && (
            <MapNotice>Trip changed. Analyze routes again to update this result.</MapNotice>
          )}
          <TripOverlay map={map} mapRoutes={mapRoutes} features={features} palette={palette} />
        </div>
        <MapControls map={map} tripBounds={features.bounds} />
      </div>
      <WeatherLegend className="mt-auto hidden roomy:grid" />
    </>
  )
}

export function MapCanvas() {
  const analysis = useTripAnalysis()
  const { attachMap, map, isUnsupported, hasTileError } = useMapInstance()
  const [isRetrying, setIsRetrying] = useState(false)

  if (isUnsupported) {
    return (
      <div className="grid h-full place-items-center p-6">
        <EmptyState {...UNSUPPORTED} />
      </div>
    )
  }

  const retryTiles = () => {
    setIsRetrying(true)
    map?.getSource<VectorTileSource>(BASEMAP_SOURCE_ID)?.setUrl(BASEMAP_TILES_URL)
    map?.once('idle', () => setIsRetrying(false))
  }

  return (
    <>
      <div ref={attachMap} className="size-full" />
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3 pb-8">
        {map && <MapSurface map={map} analysis={analysis} />}
        {hasTileError && (
          <MapNotice>
            The background map did not load. Routes and weather still work.
            <Button variant="outline" disabled={isRetrying} onClick={retryTiles}>
              Try again
            </Button>
          </MapNotice>
        )}
      </div>
    </>
  )
}
