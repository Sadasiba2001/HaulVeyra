import type { RiskLevel } from '@/types/risk'
import type { Checkpoint, TripPlan } from '@/types/trip-plan'
import type { CorridorFeature, Position, WeatherTimeline } from '@/types/weather-timeline'
import { buildPlan, buildRoute } from './trip-fixtures'

const DEPARTURE = Date.parse('2026-12-22T14:00:00Z')
const HOUR_MS = 3_600_000
const HOUR_COUNT = 49

function encodeDelta(delta: number): string {
  let value = delta < 0 ? ~(delta * 2) : delta * 2
  let encoded = ''
  while (value >= 0x20) {
    encoded += String.fromCharCode((0x20 | (value & 0x1f)) + 63)
    value >>= 5
  }
  return encoded + String.fromCharCode(value + 63)
}

export function encodePolyline(positions: Position[], precision: number): string {
  const factor = 10 ** precision
  let previous = [0, 0] as [number, number]
  return positions
    .map(([longitude, latitude]) => {
      const current = [Math.round(latitude * factor), Math.round(longitude * factor)] as const
      const encoded = encodeDelta(current[0] - previous[0]) + encodeDelta(current[1] - previous[1])
      previous = [...current]
      return encoded
    })
    .join('')
}

export function buildCheckpoint(
  routeId: string,
  index: number,
  [longitude, latitude]: Position,
  overall_risk: RiskLevel = 'low',
): Checkpoint {
  return {
    id: `${routeId}-checkpoint-${index + 1}`,
    sequence: index + 1,
    latitude,
    longitude,
    distance_miles: index * 100,
    arrival_time: new Date(DEPARTURE + index * 2 * HOUR_MS).toISOString(),
    elapsed_seconds: index * 7200,
    timing_method: 'interpolated',
    weather: {
      status: 'available',
      issue: null,
      wind_speed_mph: 10,
      wind_gust_mph: 22,
      rain_in_per_hour: 0.12,
      snowfall_in_per_hour: 0,
      wind_forecast_time: null,
      precipitation_period_start: null,
      precipitation_period_end: null,
      retrieved_at: null,
    },
    risk: {
      overall_risk,
      hazards: [{ hazard: 'wind', risk_level: overall_risk, is_raised_by_cargo_weight: true }],
      primary_hazards: ['wind'],
      reasons: [`Reason for checkpoint ${index + 1}.`],
      weather_completeness_percent: 100,
    },
  }
}

export function buildMappedRoute(number: number, risks: RiskLevel[] = ['low', 'severe', 'low']) {
  const positions = risks.map((_, index): Position => [-87 - index * 2, 41 - number + 1])
  return buildRoute(number, {
    distance_miles: (risks.length - 1) * 100,
    geometry: { encoded_polyline: encodePolyline(positions, 6), precision: 6 },
    checkpoints: risks.map((risk, index) =>
      buildCheckpoint(`route-${number}`, index, positions[index] as Position, risk),
    ),
  })
}

export function buildMappedPlan(overrides: Partial<TripPlan> = {}): TripPlan {
  return buildPlan({ routes: [buildMappedRoute(1), buildMappedRoute(2)], ...overrides })
}

export function buildTimeline(plan: TripPlan, lastAvailableHour = 48): WeatherTimeline {
  const readHours = <Value>(available: (hour: number) => Value, missing: Value) =>
    Array.from({ length: HOUR_COUNT }, (_, hour) =>
      hour <= lastAvailableHour ? available(hour) : missing,
    )

  const features = plan.routes.flatMap((route) =>
    route.checkpoints.map((checkpoint): CorridorFeature => ({
      type: 'Feature',
      id: checkpoint.id,
      geometry: { type: 'Point', coordinates: [checkpoint.longitude, checkpoint.latitude] },
      properties: {
        route_ids: [route.id],
        checkpoint_ids: [checkpoint.id],
        forecast_grid_position: null,
        issues: [],
        wind_speed_mph: readHours((hour) => hour, null),
        wind_gust_mph: readHours((hour) => hour * 2, null),
        rain_in_per_hour: readHours(() => 0.1, null),
        snowfall_in_per_hour: readHours(() => 0, null),
        risk_levels: readHours<RiskLevel>((hour) => (hour < 24 ? 'low' : 'high'), 'unknown'),
      },
    })),
  )

  return {
    trip: {
      departure_time: plan.trip.departure_time,
      cargo_weight_lb: 35_000,
      checkpoint_interval_miles: 25,
    },
    weather_provider: 'open_meteo',
    hours: Array.from({ length: HOUR_COUNT }, (_, hour) => {
      const time = new Date(DEPARTURE + hour * HOUR_MS).toISOString()
      return {
        offset_hours: hour,
        time,
        wind_forecast_time: time,
        precipitation_period_start: time,
        precipitation_period_end: time,
        coverage_percent: hour <= lastAvailableHour ? 100 : 0,
      }
    }),
    corridor: { type: 'FeatureCollection', features },
    coverage_percent: Math.round(((lastAvailableHour + 1) / HOUR_COUNT) * 100),
    forecast_freshness: null,
    limitations: [],
    attributions: [],
  }
}
