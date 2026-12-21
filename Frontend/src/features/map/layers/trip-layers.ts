import type {
  DataDrivenPropertyValueSpecification,
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
} from 'maplibre-gl'
import { RISK_LEVELS } from '@/config/risk'
import { getColor, getRiskColor, getState } from './map-state'

export const TRIP_SOURCES = {
  routes: 'trip-routes',
  segments: 'trip-segments',
  checkpoints: 'trip-checkpoints',
  labels: 'trip-labels',
  endpoints: 'trip-endpoints',
} as const

export const ROUTE_HIT_LAYER = 'route-hit'
export const CHECKPOINT_HIT_LAYERS = ['checkpoint-hazards', 'checkpoints']
export const CHECKPOINT_LAYERS = [
  ...CHECKPOINT_HIT_LAYERS,
  'checkpoint-selected-ring',
  'checkpoint-selected',
]
export const RISK_LINE_LAYERS = ['route-risk']
export const LOWEST_TRIP_LAYER = 'route-alternative-casing'

const IS_SELECTED: ExpressionSpecification = ['==', ['get', 'routeId'], getState('selectedRouteId')]
const IS_HOVERED: ExpressionSpecification = ['==', ['get', 'routeId'], getState('hoveredRouteId')]
const IS_VISIBLE: ExpressionSpecification = ['any', IS_SELECTED, getState('areAlternativesVisible')]
const IS_VISIBLE_ALTERNATIVE: FilterSpecification = [
  'all',
  ['!', IS_SELECTED],
  getState('areAlternativesVisible'),
] as FilterSpecification
const IS_SELECTED_CHECKPOINT: ExpressionSpecification = [
  '==',
  ['get', 'id'],
  getState('selectedCheckpointId'),
]

const IS_HAZARD: ExpressionSpecification = [
  'match',
  ['get', 'risk'],
  ['high', 'severe', 'no_travel'],
  true,
  false,
]

const PLACEMENT_ORDER: ExpressionSpecification = [
  '+',
  ['case', IS_SELECTED, 0, 10],
  [
    'match',
    ['get', 'risk'],
    'no_travel',
    0,
    'severe',
    1,
    'high',
    2,
    'moderate',
    3,
    'unknown',
    4,
    5,
  ],
]

const SEGMENT_COLOR = [
  'match',
  ['feature-state', 'risk'],
  ...RISK_LEVELS.flatMap((level) => [level, getRiskColor(level)]),
  getRiskColor('unknown'),
] as unknown as DataDrivenPropertyValueSpecification<string>

const roundLine = { 'line-cap': 'round', 'line-join': 'round' } as const

export const TRIP_LAYERS: LayerSpecification[] = [
  {
    id: LOWEST_TRIP_LAYER,
    type: 'line',
    source: TRIP_SOURCES.routes,
    filter: IS_VISIBLE_ALTERNATIVE,
    layout: roundLine,
    paint: { 'line-color': getColor('routeCasing'), 'line-width': 5, 'line-opacity': 0.8 },
  },
  {
    id: 'route-alternative-hover',
    type: 'line',
    source: TRIP_SOURCES.routes,
    filter: ['all', ['!', IS_SELECTED], IS_HOVERED] as FilterSpecification,
    layout: roundLine,
    paint: { 'line-color': getColor('route'), 'line-width': 9, 'line-opacity': 0.35 },
  },
  {
    id: 'route-alternative',
    type: 'line',
    source: TRIP_SOURCES.routes,
    filter: IS_VISIBLE_ALTERNATIVE,
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': getColor('routeAlternative'),
      'line-width': 2,
      'line-dasharray': [3, 2],
    },
  },
  {
    id: 'route-selected-casing',
    type: 'line',
    source: TRIP_SOURCES.routes,
    filter: IS_SELECTED as FilterSpecification,
    layout: roundLine,
    paint: { 'line-color': getColor('routeCasing'), 'line-width': 10 },
  },
  {
    id: 'route-selected',
    type: 'line',
    source: TRIP_SOURCES.routes,
    filter: IS_SELECTED as FilterSpecification,
    layout: roundLine,
    paint: { 'line-color': getColor('route'), 'line-width': 5.5 },
  },
  {
    id: 'route-risk',
    type: 'line',
    source: TRIP_SOURCES.segments,
    filter: IS_SELECTED as FilterSpecification,
    layout: { 'line-join': 'round', visibility: 'none' },
    paint: { 'line-color': SEGMENT_COLOR, 'line-width': 3.5 },
  },
  {
    id: ROUTE_HIT_LAYER,
    type: 'line',
    source: TRIP_SOURCES.routes,
    filter: IS_VISIBLE as FilterSpecification,
    paint: { 'line-width': 22, 'line-opacity': 0 },
  },
]

function createCheckpointLayer(id: string, isHazardLayer: boolean): LayerSpecification {
  const isShown = isHazardLayer ? IS_HAZARD : (['!', IS_HAZARD] as ExpressionSpecification)
  return {
    id,
    type: 'symbol',
    source: TRIP_SOURCES.checkpoints,
    filter: ['all', IS_VISIBLE, isShown] as FilterSpecification,
    layout: {
      'icon-image': ['concat', 'risk-', ['get', 'risk']],
      'icon-size': ['case', IS_SELECTED, 1, 0.75],
      'icon-padding': 3,
      'symbol-sort-key': PLACEMENT_ORDER,
    },
  }
}

export const TRIP_SYMBOL_LAYERS: LayerSpecification[] = [
  createCheckpointLayer('checkpoints', false),
  {
    id: 'trip-endpoints',
    type: 'symbol',
    source: TRIP_SOURCES.endpoints,
    layout: {
      'icon-image': ['concat', 'endpoint-', ['get', 'kind']],
      'icon-allow-overlap': true,
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 15,
      'text-variable-anchor': ['top', 'left', 'right', 'bottom'],
      'text-radial-offset': 0.9,
      'text-optional': true,
    },
    paint: {
      'text-color': getColor('text'),
      'text-halo-color': getColor('labelHalo'),
      'text-halo-width': 2,
    },
  },
  {
    id: 'route-label',
    type: 'symbol',
    source: TRIP_SOURCES.labels,
    filter: IS_VISIBLE as FilterSpecification,
    layout: {
      'icon-image': ['case', IS_SELECTED, 'route-label-selected', 'route-label'],
      'icon-text-fit': 'both',
      'icon-text-fit-padding': [4, 8, 4, 8],
      'icon-allow-overlap': true,
      'text-allow-overlap': true,
      'text-field': ['get', 'text'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-offset': [0, -1.8],
      'symbol-sort-key': ['case', IS_SELECTED, 1, 0],
    },
    paint: { 'text-color': ['case', IS_SELECTED, getColor('selectedText'), getColor('text')] },
  },
  createCheckpointLayer('checkpoint-hazards', true),
  {
    id: 'checkpoint-selected-ring',
    type: 'circle',
    source: TRIP_SOURCES.checkpoints,
    filter: IS_SELECTED_CHECKPOINT as FilterSpecification,
    paint: {
      'circle-radius': 14,
      'circle-color': getColor('surface'),
      'circle-stroke-color': getColor('route'),
      'circle-stroke-width': 3,
    },
  },
  {
    id: 'checkpoint-selected',
    type: 'symbol',
    source: TRIP_SOURCES.checkpoints,
    filter: IS_SELECTED_CHECKPOINT as FilterSpecification,
    layout: {
      'icon-image': ['concat', 'risk-', ['get', 'risk']],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
    },
  },
]
