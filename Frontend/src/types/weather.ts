import type { RiskLevel } from './risk'

export type WeatherMeasurement =
  'wind_speed_mph' | 'wind_gust_mph' | 'rain_in_per_hour' | 'snowfall_in_per_hour'

export type WeatherLayerId = 'risk' | WeatherMeasurement

export type WeatherReading = Record<WeatherMeasurement, number | null> & {
  risk_level: RiskLevel
}
