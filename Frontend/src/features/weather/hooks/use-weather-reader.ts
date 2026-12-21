import { useMemo } from 'react'
import { useMapStore } from '@/stores/map-store'
import {
  createForecastReader,
  indexCorridor,
  readArrivalWeather,
  type WeatherReader,
} from '../utils/weather-reader'
import { useWeatherTimeline } from './use-weather-timeline'

const EMPTY_CORRIDOR = new Map<string, never>()

export function useWeatherReader(): WeatherReader {
  const mode = useMapStore((state) => state.forecastMode)
  const hour = useMapStore((state) => state.forecastHour)
  const { data: timeline } = useWeatherTimeline()
  const corridor = useMemo(() => (timeline ? indexCorridor(timeline) : EMPTY_CORRIDOR), [timeline])

  return useMemo(
    () => (mode === 'arrival' ? readArrivalWeather : createForecastReader(corridor, hour)),
    [mode, corridor, hour],
  )
}
