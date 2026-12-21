import { describe, expect, it } from 'vitest'
import { encodePolyline } from '@/test/map-fixtures'
import { buildRoute } from '@/test/trip-fixtures'
import type { Position } from '@/types/weather-timeline'
import { decodePolyline, MalformedPolylineError } from '../utils/polyline'
import { createRoutePath, getPositionAt, readRoutePath, slicePath } from '../utils/route-path'

const EQUATOR: Position[] = [
  [0, 0],
  [1, 0],
  [4, 0],
]

describe('decodePolyline', () => {
  it('returns longitude before latitude', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ])
  })

  it.each([5, 6])('respects precision %i', (precision) => {
    const positions: Position[] = [
      [-87.62442, 41.87556],
      [-86.15835, 39.76833],
    ]
    expect(decodePolyline(encodePolyline(positions, precision), precision)).toEqual(positions)
  })

  it.each(['_p~iF~ps|U_', '_p~iF', '\u0001\u0002', '~~~~~~~~~~~~'])(
    'rejects malformed text %j',
    (encoded) => {
      expect(() => decodePolyline(encoded, 5)).toThrow(MalformedPolylineError)
    },
  )
})

describe('route path', () => {
  const path = createRoutePath(EQUATOR, 400)

  it('matches the distance reported by the backend', () => {
    expect([...path.miles].map(Math.round)).toEqual([0, 100, 400])
  })

  it('finds positions along the road and stays inside it', () => {
    expect(getPositionAt(path, 250)[0]).toBeCloseTo(2.5)
    expect(getPositionAt(path, -5)).toEqual([0, 0])
    expect(getPositionAt(path, 900)).toEqual([4, 0])
  })

  it('keeps the road shape inside a slice', () => {
    expect(slicePath(path, 50, 200).map(([longitude]) => Number(longitude.toFixed(3)))).toEqual([
      0.5, 1, 2,
    ])
  })

  it.each(['', '_p~iF', encodePolyline([[1, 1]], 6)])('has no path for geometry %j', (encoded) => {
    const geometry = { encoded_polyline: encoded, precision: 6 }
    expect(readRoutePath(buildRoute(1, { geometry }))).toBeNull()
  })
})
