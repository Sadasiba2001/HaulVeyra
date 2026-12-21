import { CloudRain, ShieldAlert, Snowflake, Tornado, Wind, type LucideIcon } from 'lucide-react'
import type { Quantity } from '@/lib/units'
import type { WeatherLayerId, WeatherMeasurement } from '@/types/weather'

export interface WeatherScale {
  quantity: Quantity
  ticks: readonly number[]
  colorTokens: readonly [weak: string, medium: string, strong: string]
}

interface WeatherLayerDefinition {
  id: WeatherLayerId
  label: string
  description: string
  Icon: LucideIcon
}

const WIND_COLORS = [
  '--weather-wind-weak',
  '--weather-wind-medium',
  '--weather-wind-strong',
] as const

export const WEATHER_SCALES: Record<WeatherMeasurement, WeatherScale> = {
  wind_speed_mph: { quantity: 'speed', ticks: [0, 10, 20, 30, 40, 55], colorTokens: WIND_COLORS },
  wind_gust_mph: { quantity: 'speed', ticks: [0, 15, 30, 45, 60, 75], colorTokens: WIND_COLORS },
  rain_in_per_hour: {
    quantity: 'rain',
    ticks: [0, 0.05, 0.1, 0.25, 0.5, 1],
    colorTokens: ['--weather-rain-weak', '--weather-rain-medium', '--weather-rain-strong'],
  },
  snowfall_in_per_hour: {
    quantity: 'snow',
    ticks: [0, 0.25, 0.5, 1, 2, 3],
    colorTokens: ['--weather-snow-weak', '--weather-snow-medium', '--weather-snow-strong'],
  },
}

export const WEATHER_LAYERS: readonly WeatherLayerDefinition[] = [
  { id: 'risk', label: 'Risk', description: 'Weather risk for this cargo', Icon: ShieldAlert },
  { id: 'wind_speed_mph', label: 'Wind', description: 'Sustained wind', Icon: Wind },
  { id: 'wind_gust_mph', label: 'Gusts', description: 'Wind gusts', Icon: Tornado },
  { id: 'rain_in_per_hour', label: 'Rain', description: 'Rainfall', Icon: CloudRain },
  { id: 'snowfall_in_per_hour', label: 'Snow', description: 'Snowfall', Icon: Snowflake },
]
