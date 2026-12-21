import { useTripAnalysis } from '@/features/routes/hooks/use-trip-analysis'
import { formatZonedTime, type ZonedTime } from '@/lib/format'
import { useMapStore } from '@/stores/map-store'

const HOUR_MS = 60 * 60 * 1000

export function useForecastTime(): ZonedTime | null {
  const analysis = useTripAnalysis()
  const mode = useMapStore((state) => state.forecastMode)
  const hour = useMapStore((state) => state.forecastHour)
  if (!analysis || mode === 'arrival') return null

  const { origin, plan } = analysis
  const instant = new Date(Date.parse(plan.trip.departure_time) + hour * HOUR_MS)
  return formatZonedTime(instant, origin.timezone ?? 'UTC')
}
