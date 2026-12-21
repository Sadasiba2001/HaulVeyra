import type { LngLat } from 'maplibre-gl'
import type { Coordinates } from '@/types/api'

const DECIMAL_PLACES = 6

const round = (degrees: number) => Number(degrees.toFixed(DECIMAL_PLACES))

export function toCoordinates({ lat, lng }: Pick<LngLat, 'lat' | 'lng'>): Coordinates {
  return { latitude: round(lat), longitude: round(lng) }
}
