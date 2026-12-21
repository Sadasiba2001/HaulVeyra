import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { IconButton } from '@/components/common/icon-button'
import { Slider } from '@/components/ui/slider'
import { formatPercent } from '@/lib/format'
import { LAST_FORECAST_HOUR, useMapStore } from '@/stores/map-store'
import type { WeatherTimeline } from '@/types/weather-timeline'
import { useForecastPlayback } from '../hooks/use-forecast-playback'
import { useForecastTime } from '../hooks/use-forecast-time'
import { describeOffset, findLastAvailableHour } from '../utils/timeline-hours'

const LABELED_HOURS = [0, 12, 24, 36, 48]

export function ForecastSlider({ timeline }: { timeline: WeatherTimeline }) {
  const hour = useMapStore((state) => state.forecastHour)
  const setForecastHour = useMapStore((state) => state.setForecastHour)
  const setPlaying = useMapStore((state) => state.setPlaying)
  const { isPlaying, togglePlayback } = useForecastPlayback(findLastAvailableHour(timeline.hours))
  const time = useForecastTime()
  const coverage = timeline.hours[hour]?.coverage_percent ?? 0
  const timeLabel = time ? `${time.date}, ${time.time} ${time.zone}` : ''

  const goTo = (nextHour: number) => {
    setPlaying(false)
    setForecastHour(nextHour)
  }

  return (
    <div className="flex flex-col gap-x-4 md:flex-row md:items-center">
      <div className="flex items-center gap-3 md:order-last md:w-52 md:flex-col md:items-end md:gap-0">
        <p className="font-mono text-sm">{timeLabel}</p>
        <p className="text-[0.8125rem] text-muted-foreground">
          +{hour} h{coverage < 100 && `, ${coverage > 0 ? formatPercent(coverage) : 'no'} coverage`}
        </p>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <IconButton
          label={isPlaying ? 'Pause forecast' : 'Play forecast'}
          icon={isPlaying ? Pause : Play}
          onClick={togglePlayback}
        />
        <IconButton
          label="Previous hour"
          icon={ChevronLeft}
          disabled={hour === 0}
          onClick={() => goTo(hour - 1)}
        />
        <div className="relative min-w-0 flex-1 px-2 pb-2">
          <Slider
            min={0}
            max={LAST_FORECAST_HOUR}
            step={1}
            value={[hour]}
            onValueChange={([value = 0]) => goTo(value)}
            thumbLabel="Forecast hour"
            valueText={`${timeLabel}, ${describeOffset(hour)}`}
          />
          <ul
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 flex justify-between font-mono text-xs text-muted-foreground"
          >
            {LABELED_HOURS.map((label) => (
              <li key={label} className="w-0 text-center">
                <span className="inline-block -translate-x-1/2">{label}</span>
              </li>
            ))}
          </ul>
        </div>
        <IconButton
          label="Next hour"
          icon={ChevronRight}
          disabled={hour === LAST_FORECAST_HOUR}
          onClick={() => goTo(hour + 1)}
        />
        <IconButton
          label="Back to departure"
          icon={RotateCcw}
          disabled={hour === 0}
          onClick={() => goTo(0)}
        />
      </div>
    </div>
  )
}
