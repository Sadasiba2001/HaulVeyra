import { describe, expect, it } from 'vitest'
import { RISK_LEVELS } from '@/config/risk'
import { readArrivalWeather } from '@/features/weather/utils/weather-reader'
import { buildMappedRoute } from '@/test/map-fixtures'
import type { WeatherLayerId, WeatherReading } from '@/types/weather'
import type { MapPalette } from '../config/map-palette'
import { COLOR_BYTES_PER_PIECE, paintCorridor } from '../utils/corridor-colors'
import { createCorridorMesh, listCheckpoints } from '../utils/corridor-mesh'
import { readMapRoutes } from '../utils/trip-features'

const palette = {
  colors: {},
  risk: Object.fromEntries(RISK_LEVELS.map((level, index) => [level, `#0000${index}0`])),
  read: (token: string) => (token.endsWith('weak') ? '#000000' : '#ff0000'),
} as unknown as MapPalette

const mapRoutes = readMapRoutes([buildMappedRoute(1), buildMappedRoute(2, ['low', 'low'])])
const mesh = createCorridorMesh(mapRoutes, 50)
const arrival = listCheckpoints(mapRoutes).map(readArrivalWeather)

function paint(readings: WeatherReading[], layer: WeatherLayerId) {
  const bytes = paintCorridor(mesh.pieces, readings, layer, palette)
  return mesh.pieces.map((_, index) => {
    const start = index * COLOR_BYTES_PER_PIECE
    return {
      start: [...bytes.slice(start, start + 4)],
      end: [...bytes.slice(start + 4, start + 8)],
    }
  })
}

const change = (index: number, reading: Partial<WeatherReading>) =>
  arrival.map((item, position) => (position === index ? { ...item, ...reading } : item))

describe('corridor mesh', () => {
  it('follows each route without gaps or links between routes', () => {
    expect(mesh.pieces.map(({ checkpointIndex }) => checkpointIndex)).toEqual([0, 0, 1, 1, 3, 3])
    const corners = [...mesh.coordinates]
    expect(corners.slice(2, 4)).toEqual(corners.slice(4, 6))
    expect(corners.slice(14, 16)).not.toEqual(corners.slice(16, 18))
  })

  it('has no shading for a route without a road line', () => {
    const route = { ...buildMappedRoute(1), geometry: { encoded_polyline: '', precision: 6 } }
    expect(createCorridorMesh(readMapRoutes([route]), 50).pieces).toEqual([])
  })
})

describe('corridor colors', () => {
  it('keeps one risk level until the next checkpoint', () => {
    const [first, , third] = paint(arrival, 'risk')
    expect(first?.start.slice(0, 3)).toEqual([0, 0, 0x00])
    expect(first?.start).toEqual(first?.end)
    expect(third?.start.slice(0, 3)).toEqual([0, 0, 0x30])
  })

  it('leaves unknown risk clear', () => {
    expect(paint(change(0, { risk_level: 'unknown' }), 'risk')[0]?.start[3]).toBe(0)
  })

  it('estimates a measurement between two checkpoints', () => {
    const readings = change(1, { wind_speed_mph: 55 })
    const [first, second] = paint(readings, 'wind_speed_mph')
    expect(first?.start[0]).toBeLessThan(first?.end[0] ?? 0)
    expect(first?.end).toEqual(second?.start)
    expect(second?.end[0]).toBe(255)
  })

  it('fades out toward missing weather and never invents it', () => {
    const readings = change(1, { wind_speed_mph: null })
    const [first, second] = paint(readings, 'wind_speed_mph')
    expect(first?.start[3]).toBeGreaterThan(first?.end[3] ?? 0)
    expect(second?.end[3]).toBe(0)
    const missing = arrival.map((item) => ({ ...item, wind_speed_mph: null }))
    expect(paint(missing, 'wind_speed_mph').every(({ start }) => start[3] === 0)).toBe(true)
  })
})
