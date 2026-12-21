import type { LocationSuggestion } from '@/types/location'
import type { RiskLevel } from '@/types/risk'
import type { RankedRoute, RouteRiskSummary, TripPlan } from '@/types/trip-plan'

export const chicago: LocationSuggestion = {
  name: 'Chicago',
  formatted_address: 'Chicago, IL, United States of America',
  latitude: 41.87556,
  longitude: -87.62442,
  city: 'Chicago',
  state: 'Illinois',
  country: 'United States',
  timezone: 'America/Chicago',
}

export const denver: LocationSuggestion = {
  name: 'Denver',
  formatted_address: 'Denver, CO, United States of America',
  latitude: 39.73924,
  longitude: -104.98486,
  city: 'Denver',
  state: 'Colorado',
  country: 'United States',
  timezone: 'America/Denver',
}

const RISK_ORDER: RiskLevel[] = ['no_travel', 'severe', 'high', 'moderate', 'low', 'unknown']

export function buildDistribution(miles: Partial<Record<RiskLevel, number>>) {
  return RISK_ORDER.map((risk_level) => ({
    risk_level,
    miles: miles[risk_level] ?? 0,
    checkpoint_count: Math.ceil((miles[risk_level] ?? 0) / 25),
  }))
}

export function buildRoute(
  number: number,
  overrides: Partial<RankedRoute> = {},
  summary: Partial<RouteRiskSummary> = {},
): RankedRoute {
  return {
    id: `route-${number}`,
    rank: number,
    is_recommended: number === 1,
    recommendation_reason: `Reason for route-${number}.`,
    distance_miles: 1000 + number,
    duration_seconds: 54_000 + number * 3600,
    departure_time: '2026-12-22T08:00:00-06:00',
    arrival_time: `2026-12-23T0${number}:30:00-06:00`,
    geometry: { encoded_polyline: '', precision: 6 },
    checkpoints: [],
    ...overrides,
    risk_summary: {
      overall_risk: 'moderate',
      eligibility: 'eligible',
      exclusion_reasons: [],
      average_risk_score: 1,
      hazardous_miles: 0,
      hazardous_distance_percent: 0,
      primary_hazards: [],
      risk_distribution: buildDistribution({ low: 900, moderate: 100 }),
      hazardous_sections: [],
      weather_completeness_percent: 100,
      incomplete_weather_miles: 0,
      ...summary,
    },
  }
}

export function buildPlan(overrides: Partial<TripPlan> = {}): TripPlan {
  return {
    trip: {
      origin: { latitude: chicago.latitude, longitude: chicago.longitude },
      destination: { latitude: denver.latitude, longitude: denver.longitude },
      departure_time: '2026-12-22T08:00:00-06:00',
      checkpoint_interval_miles: 25,
      cargo_weight_category: 'over_30000_lb',
      truck: {
        cargo_weight_lb: 35_000,
        empty_weight_lb: 33_000,
        total_weight_lb: 68_000,
        height_ft: 13.5,
        width_ft: 8.5,
        length_ft: 70,
        axle_count: 5,
        axle_weight_lb: 17_000,
      },
    },
    routing_provider: 'tomtom',
    weather_provider: 'open_meteo',
    requested_route_count: 3,
    analysis_status: 'complete',
    forecast_freshness: null,
    recommendation: {
      outcome: 'recommended',
      route_id: 'route-1',
      is_provisional: false,
      provisional_reason: null,
      explanation: 'route-1 has fewer Severe miles than route-2.',
    },
    routes: [buildRoute(1), buildRoute(2), buildRoute(3)],
    failed_routes: [],
    warnings: [],
    limitations: ['Travel times exclude mandatory driver rest breaks.'],
    attributions: [{ text: 'Weather data by Open-Meteo', url: 'https://open-meteo.com/' }],
    timeline_token: 'token',
    ...overrides,
  }
}
