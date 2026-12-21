import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  SymbolLayerSpecification,
} from 'maplibre-gl'
import type { MapColor } from '../config/map-palette'
import { BASEMAP_SOURCE_ID } from '../config/map-config'
import { getColor } from './map-state'

const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name']]

const isClass = (...classes: string[]): FilterSpecification => [
  'match',
  ['get', 'class'],
  classes,
  true,
  false,
]

interface RoadOptions {
  id: string
  classes: string[]
  color: MapColor
  minzoom: number
  width: [zoom: number, width: number][]
}

function createRoadLayer({ id, classes, color, minzoom, width }: RoadOptions): LayerSpecification {
  return {
    id,
    type: 'line',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'transportation',
    minzoom,
    filter: isClass(...classes),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': getColor(color),
      'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], ...width.flat()],
    },
  }
}

interface PlaceOptions {
  id: string
  filter: FilterSpecification
  minzoom?: number
  maxzoom?: number
  size: [zoom: number, size: number][]
  isRegion?: boolean
}

function createPlaceLayer({
  id,
  filter,
  minzoom = 0,
  maxzoom = 24,
  size,
  isRegion = false,
}: PlaceOptions): SymbolLayerSpecification {
  return {
    id,
    type: 'symbol',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'place',
    minzoom,
    maxzoom,
    filter,
    layout: {
      'text-field': NAME,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], ...size.flat()],
      'text-max-width': 8,
      'text-padding': 6,
      'symbol-sort-key': ['get', 'rank'],
      ...(isRegion && { 'text-transform': 'uppercase', 'text-letter-spacing': 0.3 }),
    },
    paint: {
      'text-color': getColor('label'),
      'text-halo-color': getColor('labelHalo'),
      'text-halo-width': 1.4,
      'text-opacity': isRegion ? 0.75 : 1,
    },
  }
}

export const BASE_LAYERS: LayerSpecification[] = [
  { id: 'land', type: 'background', paint: { 'background-color': getColor('land') } },
  {
    id: 'landcover',
    type: 'fill',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'landcover',
    filter: isClass('wood', 'forest'),
    paint: { 'fill-color': getColor('landcover'), 'fill-antialias': false },
  },
  {
    id: 'water',
    type: 'fill',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'water',
    filter: ['!=', ['get', 'brunnel'], 'tunnel'],
    paint: { 'fill-color': getColor('water') },
  },
  {
    id: 'waterway',
    type: 'line',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'waterway',
    minzoom: 8,
    paint: { 'line-color': getColor('water'), 'line-width': 1.5 },
  },
  createRoadLayer({
    id: 'road-minor',
    classes: ['minor', 'service', 'tertiary'],
    color: 'roadMinor',
    minzoom: 10,
    width: [
      [10, 0.5],
      [14, 3],
      [18, 14],
    ],
  }),
  createRoadLayer({
    id: 'road-major',
    classes: ['primary', 'secondary', 'trunk'],
    color: 'roadMajor',
    minzoom: 5,
    width: [
      [5, 0.5],
      [10, 1.4],
      [14, 5],
      [18, 20],
    ],
  }),
  createRoadLayer({
    id: 'road-motorway',
    classes: ['motorway'],
    color: 'roadMotorway',
    minzoom: 3,
    width: [
      [3, 0.5],
      [6, 1],
      [10, 2.4],
      [14, 7],
      [18, 26],
    ],
  }),
  {
    id: 'boundary-state',
    type: 'line',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
    paint: {
      'line-color': getColor('boundary'),
      'line-width': 0.8,
      'line-opacity': 0.7,
      'line-dasharray': [4, 3],
    },
  },
  {
    id: 'boundary-country',
    type: 'line',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': getColor('boundary'), 'line-width': 1.4 },
  },
]

export const LABEL_LAYERS: LayerSpecification[] = [
  {
    id: 'label-motorway',
    type: 'symbol',
    source: BASEMAP_SOURCE_ID,
    'source-layer': 'transportation_name',
    minzoom: 7,
    filter: ['all', isClass('motorway', 'trunk'), ['has', 'ref']] as FilterSpecification,
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 320,
      'text-field': ['get', 'ref'],
      'text-font': ['Noto Sans Regular'],
      'text-size': 11,
      'text-rotation-alignment': 'viewport',
    },
    paint: {
      'text-color': getColor('label'),
      'text-halo-color': getColor('labelHalo'),
      'text-halo-width': 2,
    },
  },
  createPlaceLayer({
    id: 'label-town',
    filter: isClass('town', 'village', 'suburb'),
    minzoom: 8,
    size: [
      [8, 11],
      [14, 14],
    ],
  }),
  createPlaceLayer({
    id: 'label-state',
    filter: isClass('state'),
    minzoom: 3.5,
    maxzoom: 7.5,
    size: [
      [3.5, 9],
      [7, 13],
    ],
    isRegion: true,
  }),
  createPlaceLayer({
    id: 'label-city',
    filter: isClass('city'),
    minzoom: 3.5,
    size: [
      [3.5, 11],
      [8, 14],
      [12, 17],
    ],
  }),
  createPlaceLayer({
    id: 'label-country',
    filter: isClass('country'),
    maxzoom: 4.5,
    size: [
      [1, 11],
      [4, 15],
    ],
    isRegion: true,
  }),
]
