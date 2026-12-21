import type { Attribution } from './api'
import type { RiskLevel } from './risk'
import type { CheckpointIntervalMiles, ForecastFreshness, WeatherIssue } from './trip-plan'

export type Position = [longitude: number, latitude: number]

export interface TimelineHour {
  offset_hours: number
  time: string
  wind_forecast_time: string
  precipitation_period_start: string
  precipitation_period_end: string
  coverage_percent: number
}

export interface CorridorProperties {
  route_ids: string[]
  checkpoint_ids: string[]
  forecast_grid_position: Position | null
  issues: WeatherIssue[]
  wind_speed_mph: (number | null)[]
  wind_gust_mph: (number | null)[]
  rain_in_per_hour: (number | null)[]
  snowfall_in_per_hour: (number | null)[]
  risk_levels: RiskLevel[]
}

export interface CorridorFeature {
  type: 'Feature'
  id: string
  geometry: { type: 'Point'; coordinates: Position }
  properties: CorridorProperties
}

export interface WeatherTimeline {
  trip: {
    departure_time: string
    cargo_weight_lb: number
    checkpoint_interval_miles: CheckpointIntervalMiles
  }
  weather_provider: string
  hours: TimelineHour[]
  corridor: { type: 'FeatureCollection'; features: CorridorFeature[] }
  coverage_percent: number
  forecast_freshness: ForecastFreshness | null
  limitations: string[]
  attributions: Attribution[]
}
