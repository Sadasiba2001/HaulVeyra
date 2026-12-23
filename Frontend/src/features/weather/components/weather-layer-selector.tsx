import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'
import { useMapStore } from '@/stores/map-store'
import { WEATHER_LAYERS } from '../config/weather-layers'

export function WeatherLayerSelector({ className }: { className?: string }) {
  const weatherLayer = useMapStore((state) => state.weatherLayer)
  const isWeatherVisible = useMapStore((state) => state.isWeatherVisible)
  const setWeatherLayer = useMapStore((state) => state.setWeatherLayer)
  const toggleOption = useMapStore((state) => state.toggleOption)

  return (
    <ToggleGroup
      type="single"
      aria-label="Weather layer"
      value={isWeatherVisible ? weatherLayer : ''}
      onValueChange={(value) => {
        const layer = WEATHER_LAYERS.find(({ id }) => id === value)
        if (layer) setWeatherLayer(layer.id)
        else toggleOption('isWeatherVisible')
      }}
      className={cn('w-auto bg-background max-[390px]:gap-0', className)}
    >
      {WEATHER_LAYERS.map(({ id, label, description, Icon }) => (
        <ToggleGroupItem
          key={id}
          value={id}
          title={description}
          className="group flex-auto gap-2 px-3"
        >
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only min-[390px]:group-data-[state=on]:not-sr-only @2xl:not-sr-only">
            {label}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
