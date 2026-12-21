import { requestData } from '@/lib/api/client'
import type { WeatherTimeline } from '@/types/weather-timeline'

const TIMELINE_TIMEOUT_MS = 65_000

export function getWeatherTimeline(
  timelineToken: string,
  signal: AbortSignal,
): Promise<WeatherTimeline> {
  return requestData<WeatherTimeline>({
    method: 'POST',
    url: '/weather/timeline/',
    data: { timeline_token: timelineToken },
    signal,
    timeout: TIMELINE_TIMEOUT_MS,
  })
}
