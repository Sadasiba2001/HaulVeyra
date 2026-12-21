import { create } from 'zustand'
import type { MapBounds } from '@/config/countries'
import type { Coordinates } from '@/types/api'
import type { WeatherLayerId } from '@/types/weather'

export const LAST_FORECAST_HOUR = 48

export type ForecastMode = 'arrival' | 'forecast'

export type CameraTarget = { bounds: MapBounds } | { center: Coordinates; zoom: number }

interface MapOptions {
  isWeatherVisible: boolean
  isRiskLineVisible: boolean
  areCheckpointsVisible: boolean
  areAlternativesVisible: boolean
}

export type MapOption = keyof MapOptions

interface MapState extends MapOptions {
  weatherLayer: WeatherLayerId
  forecastMode: ForecastMode
  forecastHour: number
  isPlaying: boolean
  isExpanded: boolean
  cameraTarget: CameraTarget | null
  setWeatherLayer: (layer: WeatherLayerId) => void
  setForecastMode: (mode: ForecastMode) => void
  setForecastHour: (hour: number) => void
  setPlaying: (isPlaying: boolean) => void
  setExpanded: (isExpanded: boolean) => void
  toggleOption: (option: MapOption) => void
  moveCamera: (target: CameraTarget) => void
  resetForecast: () => void
}

const INITIAL_FORECAST = { forecastMode: 'arrival', forecastHour: 0, isPlaying: false } as const

function clampHour(hour: number): number {
  return Math.min(LAST_FORECAST_HOUR, Math.max(0, Math.round(hour)))
}

export const useMapStore = create<MapState>()((set) => ({
  ...INITIAL_FORECAST,
  weatherLayer: 'risk',
  isWeatherVisible: true,
  isRiskLineVisible: false,
  areCheckpointsVisible: true,
  areAlternativesVisible: true,
  isExpanded: false,
  cameraTarget: null,
  setWeatherLayer: (weatherLayer) => set({ weatherLayer, isWeatherVisible: true }),
  setForecastMode: (forecastMode) => set({ forecastMode, isPlaying: false }),
  setForecastHour: (hour) => set({ forecastHour: clampHour(hour) }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setExpanded: (isExpanded) => set({ isExpanded }),
  toggleOption: (option) => set((state) => ({ [option]: !state[option] })),
  moveCamera: (cameraTarget) => set({ cameraTarget }),
  resetForecast: () => set(INITIAL_FORECAST),
}))
