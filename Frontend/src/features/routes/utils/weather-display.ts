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

export const MEASUREMENTS: { id: WeatherMeasurement; label: string; unit: 'mph' | 'in/hr' }[] = [
  { id: 'wind_speed_mph', label: 'Sustained wind', unit: 'mph' },
  { id: 'wind_gust_mph', label: 'Gusts', unit: 'mph' },
  { id: 'rain_in_per_hour', label: 'Rain', unit: 'in/hr' },
  { id: 'snowfall_in_per_hour', label: 'Snowfall', unit: 'in/hr' },
]

const FORMATTERS = {
  mph: new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }),
  'in/hr': new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }),
}

export function formatMeasurement(value: number | null, unit: 'mph' | 'in/hr'): string {
  return value === null ? 'Unavailable' : `${FORMATTERS[unit].format(value)} ${unit}`
}
