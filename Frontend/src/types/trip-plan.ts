import type { Attribution, Coordinates } from './api'
import type { RiskLevel } from './risk'

export type Hazard = 'wind' | 'rain' | 'snow'
export type CheckpointIntervalMiles = 10 | 25 | 50
export type WeatherIssue =
  | 'missing_values'
  | 'outside_forecast_range'
  | 'provider_unavailable'
  | 'quota_exhausted'
  | 'time_limit_reached'

export interface TripPlanRequest {
  origin: Coordinates
  destination: Coordinates
  departure_time: string
  cargo_weight_lb: number
  checkpoint_interval_miles: CheckpointIntervalMiles
}

export interface TruckProfile {
  cargo_weight_lb: number
  empty_weight_lb: number
  total_weight_lb: number
  height_ft: number
  width_ft: number
  length_ft: number
  axle_count: number
  axle_weight_lb: number
}

export interface TripSummary {
  origin: Coordinates
  destination: Coordinates
  departure_time: string
  checkpoint_interval_miles: CheckpointIntervalMiles
  cargo_weight_category: 'up_to_30000_lb' | 'over_30000_lb' | 'over_40000_lb'
  truck: TruckProfile
}

export interface RouteGeometry {
  encoded_polyline: string
  precision: number
}

export interface ArrivalWeather {
  status: 'available' | 'partial' | 'unavailable'
  issue: WeatherIssue | null
  wind_speed_mph: number | null
  wind_gust_mph: number | null
  rain_in_per_hour: number | null
  snowfall_in_per_hour: number | null
  wind_forecast_time: string | null
  precipitation_period_start: string | null
  precipitation_period_end: string | null
  retrieved_at: string | null
}

export interface HazardAssessment {
  hazard: Hazard
  risk_level: RiskLevel
  is_raised_by_cargo_weight: boolean
}

export interface CheckpointRisk {
  overall_risk: RiskLevel
  hazards: HazardAssessment[]
  primary_hazards: Hazard[]
  reasons: string[]
  weather_completeness_percent: number
}

export interface Checkpoint extends Coordinates {
  id: string
  sequence: number
  distance_miles: number
  arrival_time: string
  elapsed_seconds: number
  timing_method: 'provider' | 'interpolated' | 'estimated'
  weather: ArrivalWeather
  risk: CheckpointRisk
}

export interface RiskExposure {
  risk_level: RiskLevel
  checkpoint_count: number
  miles: number
}

export interface HazardousSection {
  risk_level: 'high' | 'severe' | 'no_travel'
  hazards: Hazard[]
  start_checkpoint_id: string
  end_checkpoint_id: string
  start_mile: number
  end_mile: number
  length_miles: number
  start_time: string
  end_time: string
}

export interface ExclusionReason {
  code: 'no_travel_conditions' | WeatherIssue
  message: string
  checkpoint_count: number
}

export interface RouteRiskSummary {
  overall_risk: RiskLevel
  eligibility: 'eligible' | 'incomplete_weather' | 'no_travel'
  exclusion_reasons: ExclusionReason[]
  average_risk_score: number | null
  hazardous_miles: number
  hazardous_distance_percent: number
  primary_hazards: Hazard[]
  risk_distribution: RiskExposure[]
  hazardous_sections: HazardousSection[]
  weather_completeness_percent: number
  incomplete_weather_miles: number
}

export interface RankedRoute {
  id: string
  rank: number
  is_recommended: boolean
  recommendation_reason: string
  distance_miles: number
  duration_seconds: number
  departure_time: string
  arrival_time: string
  geometry: RouteGeometry
  risk_summary: RouteRiskSummary
  checkpoints: Checkpoint[]
}

export interface Recommendation {
  outcome: 'recommended' | 'insufficient_weather_data' | 'do_not_travel'
  route_id: string | null
  is_provisional: boolean
  provisional_reason: string | null
  explanation: string
}

export interface FailedRoute {
  route_id: string
  code: string
  reason: string
}

export interface ForecastFreshness {
  oldest_retrieved_at: string
  newest_retrieved_at: string
}

export interface TripPlan {
  trip: TripSummary
  routing_provider: 'tomtom' | 'valhalla'
  weather_provider: string
  requested_route_count: number
  analysis_status: 'complete' | 'partial'
  forecast_freshness: ForecastFreshness | null
  recommendation: Recommendation
  routes: RankedRoute[]
  failed_routes: FailedRoute[]
  warnings: string[]
  limitations: string[]
  attributions: Attribution[]
  timeline_token: string
}
