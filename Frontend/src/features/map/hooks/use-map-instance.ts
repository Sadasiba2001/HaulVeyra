import { TABLET_QUERY } from '@/config/breakpoints'
import { useCallback, useState } from 'react'
import { Map as MapInstance, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import 'maplibre-gl/dist/maplibre-gl.css'
import { COUNTRIES } from '@/config/countries'
import { usePreferencesStore } from '@/stores/preferences-store'
import { BASEMAP_SOURCE_ID } from '../config/map-config'
import { readMapPalette } from '../config/map-palette'
import { createMapStyle } from '../config/map-style'
import { setMapImages } from '../layers/map-images'

setWorkerUrl(workerUrl)

const MAXIMUM_ZOOM = 16

function createMap(container: HTMLElement): MapInstance {
  const palette = readMapPalette()
  const map = new MapInstance({
    container,
    style: createMapStyle(palette),
    bounds: COUNTRIES[usePreferencesStore.getState().country].mapBounds,
    fitBoundsOptions: { padding: window.matchMedia(TABLET_QUERY).matches ? 24 : 8 },
    maxZoom: MAXIMUM_ZOOM,
    maxPitch: 0,
    dragRotate: false,
    pitchWithRotate: false,
    renderWorldCopies: false,
    attributionControl: false,
    fadeDuration: 0,
  })
  map.touchZoomRotate.disableRotation()
  map.keyboard.disableRotation()
  setMapImages(map, palette)
  return map
}

export function useMapInstance() {
  const [map, setMap] = useState<MapInstance | null>(null)
  const [isUnsupported, setIsUnsupported] = useState(false)
  const [hasTileError, setHasTileError] = useState(false)

  const attachMap = useCallback((container: HTMLElement | null) => {
    if (!container) return
    let instance: MapInstance
    try {
      instance = createMap(container)
    } catch {
      setIsUnsupported(true)
      return
    }

    instance.on('style.load', () => setMap(instance))
    instance.on('error', () => setHasTileError(true))
    instance.on('sourcedata', ({ sourceId, tile }) => {
      if (sourceId === BASEMAP_SOURCE_ID && tile) setHasTileError(false)
    })

    return () => {
      setMap(null)
      instance.remove()
    }
  }, [])

  return { attachMap, map, isUnsupported, hasTileError }
}
