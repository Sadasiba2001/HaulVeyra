import { useEffect } from 'react'
import { useMapStore } from '@/stores/map-store'

const HOUR_DURATION_MS = 700

export function useForecastPlayback(lastHour: number) {
  const isPlaying = useMapStore((state) => state.isPlaying)

  useEffect(() => {
    if (!isPlaying) return
    const { setForecastHour, setPlaying } = useMapStore.getState()

    const timer = setInterval(() => {
      const nextHour = useMapStore.getState().forecastHour + 1
      if (nextHour <= lastHour) setForecastHour(nextHour)
      if (nextHour >= lastHour) setPlaying(false)
    }, HOUR_DURATION_MS)
    const pauseWhenHidden = () => {
      if (document.hidden) setPlaying(false)
    }

    document.addEventListener('visibilitychange', pauseWhenHidden)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', pauseWhenHidden)
    }
  }, [isPlaying, lastHour])

  useEffect(() => () => useMapStore.getState().setPlaying(false), [])

  return {
    isPlaying,
    togglePlayback: () => {
      const { forecastHour, setForecastHour, setPlaying } = useMapStore.getState()
      if (!isPlaying && forecastHour >= lastHour) setForecastHour(0)
      setPlaying(!isPlaying)
    },
  }
}
