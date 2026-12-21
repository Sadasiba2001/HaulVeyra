import { RISK_DEFINITIONS } from '@/config/risk'
import type { RiskLevel } from '@/types/risk'

const MAP_TOKENS = {
  land: '--map-land',
  landcover: '--map-landcover',
  water: '--map-water',
  roadMinor: '--map-road-minor',
  roadMajor: '--map-road-major',
  roadMotorway: '--map-road-motorway',
  boundary: '--map-boundary',
  label: '--map-label',
  labelHalo: '--map-label-halo',
  route: '--map-route',
  routeCasing: '--map-route-casing',
  routeAlternative: '--map-route-alternative',
  surface: '--background',
  text: '--foreground',
  selected: '--selected',
  selectedText: '--selected-foreground',
  symbolDetail: '--risk-symbol-detail',
} as const

export type MapColor = keyof typeof MAP_TOKENS

export interface MapPalette {
  colors: Record<MapColor, string>
  risk: Record<RiskLevel, string>
  read: (token: string) => string
}

export function readMapPalette(): MapPalette {
  const styles = getComputedStyle(document.documentElement)
  const read = (token: string) => styles.getPropertyValue(token).trim()
  const readAll = <Key extends string>(entries: [Key, string][]) =>
    Object.fromEntries(entries.map(([key, token]) => [key, read(token)])) as Record<Key, string>

  return {
    colors: readAll(Object.entries(MAP_TOKENS) as [MapColor, string][]),
    risk: readAll(Object.values(RISK_DEFINITIONS).map(({ id, colorToken }) => [id, colorToken])),
    read,
  }
}
