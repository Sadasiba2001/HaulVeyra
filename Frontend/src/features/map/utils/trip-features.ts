import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import type { LngLatBoundsLike } from 'maplibre-gl'
import { formatAddress } from '@/lib/format'
import type { TripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import {
  formatRouteNumber,
  getRouteStanding,
  type RouteStanding,
} from '@/features/routes/utils/route-display'
import type { Coordinates } from '@/types/api'
import type { LocationSuggestion } from '@/types/location'
import type { RiskLevel } from '@/types/risk'
import type { RankedRoute } from '@/types/trip-plan'
import type { Position } from '@/types/weather-timeline'
import { measureMiles, readRoutePath, slicePath, type RoutePath } from './route-path'

export interface MapRoute {
  route: RankedRoute
  path: RoutePath | null
}

export interface TripFeatures {
  routes: FeatureCollection<LineString, { id: string; routeId: string }>
  segments: FeatureCollection<LineString, { id: string; routeId: string }>
  checkpoints: FeatureCollection<Point, { id: string; routeId: string; risk: RiskLevel }>
  labels: FeatureCollection<Point, { id: string; routeId: string; text: string }>
  endpoints: FeatureCollection<Point, { id: string; kind: 'origin' | 'destination'; name: string }>
  bounds: LngLatBoundsLike
}

const LABELED_STANDINGS: Partial<Record<RouteStanding, string>> = {
  recommended: 'Recommended',
  provisional: 'Provisional',
}

const toPosition = ({ longitude, latitude }: Coordinates): Position => [longitude, latitude]

function createCollection<Geometry extends LineString | Point, Properties>(
  features: Feature<Geometry, Properties>[],
): FeatureCollection<Geometry, Properties> {
  return { type: 'FeatureCollection', features }
}

function createPoint<Properties>(
  position: Position,
  properties: Properties,
): Feature<Point, Properties> {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: position }, properties }
}

function createLine<Properties>(
  positions: Position[],
  properties: Properties,
): Feature<LineString, Properties> {
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: positions }, properties }
}

export function readMapRoutes(routes: RankedRoute[]): MapRoute[] {
  return routes.map((route) => ({ route, path: readRoutePath(route) }))
}

function createSegments({ route, path }: MapRoute) {
  if (!path) return []
  return route.checkpoints.slice(0, -1).map((checkpoint, index) => {
    const endMile = route.checkpoints[index + 1]?.distance_miles ?? route.distance_miles
    return createLine(slicePath(path, checkpoint.distance_miles, endMile), {
      id: checkpoint.id,
      routeId: route.id,
    })
  })
}

function findMostSeparatePosition(route: RankedRoute, others: RankedRoute[]): Position | null {
  const otherPositions = others.flatMap(({ checkpoints }) => checkpoints.map(toPosition))
  const middle = (route.checkpoints.length - 1) / 2
  let best: { position: Position; score: number } | null = null

  route.checkpoints.forEach((checkpoint, index) => {
    const position = toPosition(checkpoint)
    const separation = otherPositions.reduce(
      (nearest, other) => Math.min(nearest, measureMiles(position, other)),
      otherPositions.length > 0 ? Infinity : 0,
    )
    const score = separation - Math.abs(index - middle) / 1000
    if (!best || score > best.score) best = { position, score }
  })

  return (best as { position: Position } | null)?.position ?? null
}

function createLabels({ plan }: TripAnalysis) {
  return plan.routes.flatMap((route) => {
    const others = plan.routes.filter(({ id }) => id !== route.id)
    const position = findMostSeparatePosition(route, others)
    const standing = getRouteStanding(route, plan.recommendation)
    const badge = standing && LABELED_STANDINGS[standing]
    const text = [formatRouteNumber(route.id), badge].filter(Boolean).join(' ')
    return position ? [createPoint(position, { id: route.id, routeId: route.id, text })] : []
  })
}

function getPlaceName({
  name,
  city,
  district,
  formatted_address: address,
}: LocationSuggestion): string {
  return name ?? city ?? district ?? formatAddress(address)
}

function createEndpoint(kind: 'origin' | 'destination', location: LocationSuggestion) {
  return createPoint(toPosition(location), { id: kind, kind, name: getPlaceName(location) })
}

function measureBounds(positions: Position[]): LngLatBoundsLike {
  let [west, south, east, north] = [180, 90, -180, -90]
  for (const [longitude, latitude] of positions) {
    west = Math.min(west, longitude)
    east = Math.max(east, longitude)
    south = Math.min(south, latitude)
    north = Math.max(north, latitude)
  }
  return [west, south, east, north]
}

export function createTripFeatures(analysis: TripAnalysis, mapRoutes: MapRoute[]): TripFeatures {
  const { origin, destination, plan } = analysis
  const endpoints = [createEndpoint('origin', origin), createEndpoint('destination', destination)]

  return {
    routes: createCollection(
      mapRoutes.flatMap(({ route: { id }, path }) =>
        path ? [createLine(path.positions, { id, routeId: id })] : [],
      ),
    ),
    segments: createCollection(mapRoutes.flatMap(createSegments)),
    checkpoints: createCollection(
      plan.routes.flatMap((route) =>
        route.checkpoints.map((checkpoint) =>
          createPoint(toPosition(checkpoint), {
            id: checkpoint.id,
            routeId: route.id,
            risk: checkpoint.risk.overall_risk,
          }),
        ),
      ),
    ),
    labels: createCollection(createLabels(analysis)),
    endpoints: createCollection(endpoints),
    bounds: measureBounds([
      toPosition(origin),
      toPosition(destination),
      ...mapRoutes.flatMap(({ path }) => path?.positions ?? []),
    ]),
  }
}
