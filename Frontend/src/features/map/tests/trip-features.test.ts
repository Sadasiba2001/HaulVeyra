import { describe, expect, it } from 'vitest'
import { buildMappedPlan, buildMappedRoute } from '@/test/map-fixtures'
import { chicago, denver } from '@/test/trip-fixtures'
import type { TripPlan } from '@/types/trip-plan'
import { createTripFeatures, readMapRoutes } from '../utils/trip-features'

function createFeatures(plan: TripPlan) {
  const origin = { ...chicago, needsTimeZoneChoice: false }
  const destination = { ...denver, needsTimeZoneChoice: false }
  const analysis = { origin, destination, plan }
  return createTripFeatures(analysis, readMapRoutes(plan.routes))
}

describe('trip features', () => {
  const features = createFeatures(buildMappedPlan())

  it('draws one line per route and one point per checkpoint', () => {
    expect(features.routes.features.map(({ properties }) => properties.routeId)).toEqual([
      'route-1',
      'route-2',
    ])
    expect(features.checkpoints.features).toHaveLength(6)
    expect(features.checkpoints.features[1]).toMatchObject({
      geometry: { coordinates: [-89, 41] },
      properties: { id: 'route-1-checkpoint-2', risk: 'severe' },
    })
  })

  it('colors the road from each checkpoint to the next one', () => {
    const [first, second] = features.segments.features
    expect(features.segments.features).toHaveLength(4)
    expect(first?.properties.id).toBe('route-1-checkpoint-1')
    expect(first?.geometry.coordinates.at(-1)).toEqual(second?.geometry.coordinates[0])
  })

  it('names the recommended route only', () => {
    expect(features.labels.features.map(({ properties }) => properties.text)).toEqual([
      '01 Recommended',
      '02',
    ])
  })

  it('does not call a provisional route recommended', () => {
    const plan = buildMappedPlan()
    const recommendation = { ...plan.recommendation, is_provisional: true }
    const [label] = createFeatures({ ...plan, recommendation }).labels.features
    expect(label?.properties.text).toBe('01 Provisional')
  })

  it('fits the endpoints and every route', () => {
    expect(features.bounds).toEqual([denver.longitude, 39.73924, -87, chicago.latitude])
  })

  it('keeps checkpoints when a road line is malformed', () => {
    const broken = {
      ...buildMappedRoute(2),
      geometry: { encoded_polyline: '_p~iF', precision: 6 },
    }
    const { routes, checkpoints } = createFeatures(
      buildMappedPlan({ routes: [buildMappedRoute(1), broken] }),
    )
    expect(routes.features).toHaveLength(1)
    expect(checkpoints.features).toHaveLength(6)
  })
})
