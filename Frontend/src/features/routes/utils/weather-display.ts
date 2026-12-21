import type { Quantity } from '@/lib/units'
import type { Hazard, WeatherIssue } from '@/types/trip-plan'
import type { WeatherMeasurement } from '@/types/weather'

export const HAZARD_LABELS: Record<Hazard, string> = { wind: 'Wind', rain: 'Rain', snow: 'Snow' }

export const ISSUE_MESSAGES: Record<WeatherIssue, string> = {
  missing_values: 'The provider did not send every value for this place.',
  outside_forecast_range: 'This time is outside the forecast range.',
  provider_unavailable: 'The weather provider did not answer.',
  quota_exhausted: 'The weather request limit was reached. Check again in about a minute.',
  time_limit_reached: 'The analysis ran out of time before this place was checked.',
}

export const MEASUREMENTS: { id: WeatherMeasurement; label: string; quantity: Quantity }[] = [
  { id: 'wind_speed_mph', label: 'Sustained wind', quantity: 'speed' },
  { id: 'wind_gust_mph', label: 'Gusts', quantity: 'speed' },
  { id: 'rain_in_per_hour', label: 'Rain', quantity: 'rain' },
  { id: 'snowfall_in_per_hour', label: 'Snowfall', quantity: 'snow' },
]
