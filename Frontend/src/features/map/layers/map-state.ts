import type { ExpressionSpecification } from 'maplibre-gl'
import type { RiskLevel } from '@/types/risk'
import type { MapColor, MapPalette } from '../config/map-palette'

export type MapStateKey =
  'selectedRouteId' | 'hoveredRouteId' | 'selectedCheckpointId' | 'areAlternativesVisible'

export function getState(key: MapStateKey): ExpressionSpecification {
  return ['global-state', key]
}

export function getColor(color: MapColor): ExpressionSpecification {
  return ['to-color', ['global-state', `color-${color}`]]
}

export function getRiskColor(level: RiskLevel): ExpressionSpecification {
  return ['to-color', ['global-state', `risk-${level}`]]
}

export function getColorState({ colors, risk }: MapPalette): Record<string, string> {
  return Object.fromEntries([
    ...Object.entries(colors).map(([name, value]) => [`color-${name}`, value]),
    ...Object.entries(risk).map(([level, value]) => [`risk-${level}`, value]),
  ]) as Record<string, string>
}
