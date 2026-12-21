import type { Checkpoint } from '@/types/trip-plan'
import type { WeatherReading } from '@/types/weather'
import type { CorridorProperties, WeatherTimeline } from '@/types/weather-timeline'

export type WeatherReader = (checkpoint: Checkpoint) => WeatherReading

export type CorridorIndex = ReadonlyMap<string, CorridorProperties>

const MISSING_READING: WeatherReading = {
  wind_speed_mph: null,
  wind_gust_mph: null,
  rain_in_per_hour: null,
  snowfall_in_per_hour: null,
  risk_level: 'unknown',
}

export const readArrivalWeather: WeatherReader = ({ weather, risk }) => ({
  wind_speed_mph: weather.wind_speed_mph,
  wind_gust_mph: weather.wind_gust_mph,
  rain_in_per_hour: weather.rain_in_per_hour,
  snowfall_in_per_hour: weather.snowfall_in_per_hour,
  risk_level: risk.overall_risk,
})

export function indexCorridor(timeline: WeatherTimeline): CorridorIndex {
  return new Map(
    timeline.corridor.features.flatMap(({ properties }) =>
      properties.checkpoint_ids.map((checkpointId) => [checkpointId, properties] as const),
    ),
  )
}

export function createForecastReader(corridor: CorridorIndex, hour: number): WeatherReader {
  return ({ id }) => {
    const sample = corridor.get(id)
    if (!sample) return MISSING_READING
    return {
      wind_speed_mph: sample.wind_speed_mph[hour] ?? null,
      wind_gust_mph: sample.wind_gust_mph[hour] ?? null,
      rain_in_per_hour: sample.rain_in_per_hour[hour] ?? null,
      snowfall_in_per_hour: sample.snowfall_in_per_hour[hour] ?? null,
      risk_level: sample.risk_levels[hour] ?? 'unknown',
    }
  }
}
