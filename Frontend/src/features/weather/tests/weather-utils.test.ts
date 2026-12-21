import { describe, expect, it } from 'vitest'
import { buildMappedPlan, buildTimeline } from '@/test/map-fixtures'
import type { Checkpoint } from '@/types/trip-plan'
import { WEATHER_SCALES } from '../config/weather-layers'
import { describeOffset, findLastAvailableHour } from '../utils/timeline-hours'
import { createForecastReader, indexCorridor, readArrivalWeather } from '../utils/weather-reader'
import { getScalePosition, interpolateColor, parseHexColor } from '../utils/weather-scale'

const plan = buildMappedPlan()
const checkpoint = plan.routes[0]?.checkpoints[1] as Checkpoint

describe('weather reader', () => {
  const corridor = indexCorridor(buildTimeline(plan, 30))

  it('reads arrival weather from the checkpoint', () => {
    expect(readArrivalWeather(checkpoint)).toMatchObject({
      wind_speed_mph: 10,
      risk_level: 'severe',
    })
  })

  it('reads the chosen hour from the timeline', () => {
    expect(createForecastReader(corridor, 24)(checkpoint)).toMatchObject({
      wind_speed_mph: 24,
      risk_level: 'high',
    })
  })

  it.each([
    ['a missing hour', corridor, 31],
    ['a missing checkpoint', new Map<string, never>(), 0],
  ])('reports %s as unknown', (_, index, hour) => {
    expect(createForecastReader(index, hour)(checkpoint)).toEqual({
      wind_speed_mph: null,
      wind_gust_mph: null,
      rain_in_per_hour: null,
      snowfall_in_per_hour: null,
      risk_level: 'unknown',
    })
  })
})

describe('timeline hours', () => {
  it.each([48, 30, 0])('finds the last hour with weather: %i', (hour) => {
    expect(findLastAvailableHour(buildTimeline(plan, hour).hours)).toBe(hour)
  })

  it('describes the offset in words', () => {
    expect([0, 1, 12].map(describeOffset)).toEqual([
      'at departure',
      '1 hour after departure',
      '12 hours after departure',
    ])
  })
})

describe('weather scale', () => {
  it.each([
    [0, 0],
    [5, 0.1],
    [20, 0.4],
    [55, 1],
    [90, 1],
  ])('places %i mph at %f', (value, position) => {
    expect(getScalePosition(value, WEATHER_SCALES.wind_speed_mph)).toBeCloseTo(position)
  })

  it('mixes colors between the stops', () => {
    const stops = ['#000', '#ff0000', '#ffffff'].map(parseHexColor)
    expect(interpolateColor(stops, 0.25)).toEqual([128, 0, 0])
    expect(interpolateColor(stops, 2)).toEqual([255, 255, 255])
    expect(() => parseHexColor('red')).toThrow()
  })
})
