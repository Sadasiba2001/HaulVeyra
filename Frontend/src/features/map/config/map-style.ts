import type { StyleSpecification } from 'maplibre-gl'
import { BASE_LAYERS, LABEL_LAYERS } from '../layers/base-layers'
import { getColorState } from '../layers/map-state'
import { TRIP_LAYERS, TRIP_SOURCES, TRIP_SYMBOL_LAYERS } from '../layers/trip-layers'
import { BASEMAP_GLYPHS_URL, BASEMAP_SOURCE_ID, BASEMAP_TILES_URL } from './map-config'
import type { MapPalette } from './map-palette'

const INITIAL_SELECTION = {
  selectedRouteId: '',
  hoveredRouteId: '',
  selectedCheckpointId: '',
  areAlternativesVisible: true,
}

export function createMapStyle(palette: MapPalette): StyleSpecification {
  const state = { ...INITIAL_SELECTION, ...getColorState(palette) }

  return {
    version: 8,
    glyphs: BASEMAP_GLYPHS_URL,
    state: Object.fromEntries(
      Object.entries(state).map(([key, value]) => [key, { default: value }]),
    ),
    sources: {
      [BASEMAP_SOURCE_ID]: { type: 'vector', url: BASEMAP_TILES_URL },
      ...Object.fromEntries(
        Object.values(TRIP_SOURCES).map((id) => [
          id,
          {
            type: 'geojson',
            promoteId: 'id',
            data: { type: 'FeatureCollection', features: [] },
          } as const,
        ]),
      ),
    },
    layers: [...BASE_LAYERS, ...TRIP_LAYERS, ...LABEL_LAYERS, ...TRIP_SYMBOL_LAYERS],
  }
}
