import type { RankedRoute } from '@/types/trip-plan'
import type { Position } from '@/types/weather-timeline'
import { decodePolyline, MalformedPolylineError } from './polyline'

const EARTH_RADIUS_MILES = 3958.8
const RADIANS_PER_DEGREE = Math.PI / 180

export interface RoutePath {
  positions: Position[]
  miles: Float64Array
}

export function measureMiles([fromLng, fromLat]: Position, [toLng, toLat]: Position): number {
  const latitudeHalf = Math.sin(((toLat - fromLat) * RADIANS_PER_DEGREE) / 2)
  const longitudeHalf = Math.sin(((toLng - fromLng) * RADIANS_PER_DEGREE) / 2)
  const chord =
    latitudeHalf ** 2 +
    Math.cos(fromLat * RADIANS_PER_DEGREE) *
      Math.cos(toLat * RADIANS_PER_DEGREE) *
      longitudeHalf ** 2
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(chord)))
}

export function createRoutePath(positions: Position[], totalMiles: number): RoutePath {
  const miles = new Float64Array(positions.length)
  for (let index = 1; index < positions.length; index++) {
    const previous = positions[index - 1] as Position
    miles[index] = (miles[index - 1] ?? 0) + measureMiles(previous, positions[index] as Position)
  }

  const scale = totalMiles / (miles.at(-1) || 1)
  for (let index = 0; index < miles.length; index++) miles[index] = (miles[index] ?? 0) * scale
  return { positions, miles }
}

export function readRoutePath(route: RankedRoute): RoutePath | null {
  try {
    const { encoded_polyline: encoded, precision } = route.geometry
    const positions = decodePolyline(encoded, precision)
    return positions.length > 1 ? createRoutePath(positions, route.distance_miles) : null
  } catch (error) {
    if (error instanceof MalformedPolylineError) return null
    throw error
  }
}

function findSegmentEnd(miles: Float64Array, mile: number): number {
  let low = 1
  let high = miles.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if ((miles[middle] ?? 0) < mile) low = middle + 1
    else high = middle
  }
  return low
}

export function getPositionAt({ positions, miles }: RoutePath, mile: number): Position {
  const end = findSegmentEnd(miles, mile)
  const [startLng, startLat] = positions[end - 1] as Position
  const [endLng, endLat] = positions[end] as Position
  const startMile = miles[end - 1] ?? 0
  const length = (miles[end] ?? 0) - startMile
  const fraction = length > 0 ? Math.min(1, Math.max(0, (mile - startMile) / length)) : 0
  return [startLng + (endLng - startLng) * fraction, startLat + (endLat - startLat) * fraction]
}

export function slicePath(path: RoutePath, startMile: number, endMile: number): Position[] {
  const first = findSegmentEnd(path.miles, startMile)
  const last = findSegmentEnd(path.miles, endMile)
  const start = getPositionAt(path, startMile)
  const between = path.positions
    .slice(first, last)
    .filter((_, index) => (path.miles[first + index] ?? 0) > startMile)
  return [start, ...between, getPositionAt(path, endMile)]
}
