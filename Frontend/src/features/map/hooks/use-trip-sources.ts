import { useEffect } from 'react'
import type { GeoJSONSource, Map as MapInstance } from 'maplibre-gl'
import { TRIP_SOURCES } from '../layers/trip-layers'
import { fitBounds, keepFitted } from '../utils/camera'
import type { TripFeatures } from '../utils/trip-features'

const SOURCE_NAMES = Object.keys(TRIP_SOURCES) as (keyof typeof TRIP_SOURCES)[]

export function useTripSources(map: MapInstance, features: TripFeatures) {
  useEffect(() => {
    for (const name of SOURCE_NAMES) {
      void map.getSource<GeoJSONSource>(TRIP_SOURCES[name])?.setData(features[name])
    }
    map.resize()
    fitBounds(map, features.bounds)
    return keepFitted(map, features.bounds)
  }, [map, features])
}
