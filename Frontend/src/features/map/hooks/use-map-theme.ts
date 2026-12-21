import { useEffect } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import type { MapPalette } from '../config/map-palette'
import { setMapImages } from '../layers/map-images'
import { getColorState } from '../layers/map-state'

export function useMapTheme(map: MapInstance, palette: MapPalette) {
  useEffect(() => {
    setMapImages(map, palette)
    for (const [key, color] of Object.entries(getColorState(palette))) {
      map.setGlobalStateProperty(key, color)
    }
  }, [map, palette])
}
