import { RiskLegend } from '@/components/common/risk-legend'
import { useUnits } from '@/hooks/use-units'
import { cn } from '@/lib/utils'
import { useMapStore } from '@/stores/map-store'
import type { WeatherMeasurement } from '@/types/weather'
import { WEATHER_LAYERS, WEATHER_SCALES } from '../config/weather-layers'
import { useForecastTime } from '../hooks/use-forecast-time'

function MeasurementScale({ measurement }: { measurement: WeatherMeasurement }) {
  const { ticks, quantity, colorTokens } = WEATHER_SCALES[measurement]
  const units = useUnits()
  const unit = units.getSymbol(quantity)
  const colors = colorTokens.map((token) => `var(${token})`).join(', ')

  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <div className="min-w-0 flex-1">
        <div
          aria-hidden="true"
          className="h-2.5 rounded-full"
          style={{ backgroundImage: `linear-gradient(to right, ${colors})` }}
        />
        <ul
          aria-label={`Scale in ${unit}`}
          className="mt-1 flex justify-between font-mono text-xs text-muted-foreground"
        >
          {ticks.map((tick, index) => (
            <li key={tick}>
              {units.formatTick(tick, quantity)}
              {index === ticks.length - 1 && '+'}
            </li>
          ))}
        </ul>
      </div>
      <span className="font-mono text-xs">{unit}</span>
    </div>
  )
}

export function WeatherLegend({ className }: { className?: string }) {
  const weatherLayer = useMapStore((state) => state.weatherLayer)
  const time = useForecastTime()
  const description = WEATHER_LAYERS.find(({ id }) => id === weatherLayer)?.description

  return (
    <section
      aria-label="Weather legend"
      className={cn('grid gap-2 rounded-xl border bg-background px-4 py-2.5', className)}
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <p className="font-mono text-xs text-muted-foreground uppercase">
          {time ? `${time.date}, ${time.time} ${time.zone}` : 'At arrival'}
        </p>
        {weatherLayer === 'risk' ? (
          <RiskLegend className="flex-1 justify-between gap-x-3 gap-y-1" />
        ) : (
          <MeasurementScale measurement={weatherLayer} />
        )}
      </div>
      <p className="hidden text-xs text-muted-foreground @lg:block">
        {description}. Weather is sampled at the markers and estimated between them. No shading
        means no forecast.
      </p>
    </section>
  )
}
