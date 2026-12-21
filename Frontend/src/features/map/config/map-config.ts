import type { LngLatBoundsLike } from 'maplibre-gl'
import type { Attribution } from '@/types/api'

export const BASEMAP_SOURCE_ID = 'openmaptiles'
export const BASEMAP_TILES_URL = 'https://tiles.openfreemap.org/planet'
export const BASEMAP_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'

export const UNITED_STATES_BOUNDS: LngLatBoundsLike = [-125, 24, -66.5, 49.8]

export const MAP_ATTRIBUTIONS: Attribution[] = [
  { text: 'OpenFreeMap', url: 'https://openfreemap.org/' },
  { text: '© OpenMapTiles', url: 'https://www.openmaptiles.org/' },
  { text: '© OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
]
