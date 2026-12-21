import { useId } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { IconButton } from '@/components/common/icon-button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { WeatherLegend } from '@/features/weather/components/weather-legend'
import { useMapStore, type MapOption } from '@/stores/map-store'

const OPTIONS: { id: MapOption; label: string }[] = [
  { id: 'isWeatherVisible', label: 'Weather shading' },
  { id: 'isRiskLineVisible', label: 'Risk colors on the route' },
  { id: 'areCheckpointsVisible', label: 'Checkpoints' },
  { id: 'areAlternativesVisible', label: 'All routes' },
]

function OptionSwitch({ id, label }: (typeof OPTIONS)[number]) {
  const labelId = useId()
  const isChecked = useMapStore((state) => state[id])
  const toggleOption = useMapStore((state) => state.toggleOption)

  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
      <span id={labelId}>{label}</span>
      <Switch
        aria-labelledby={labelId}
        checked={isChecked}
        onCheckedChange={() => toggleOption(id)}
      />
    </label>
  )
}

export function MapOptions() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton label="Map view" icon={SlidersHorizontal} tooltipSide="left" />
      </PopoverTrigger>
      <PopoverContent side="left" align="start" aria-label="Map view" className="w-72 px-4 py-2">
        {OPTIONS.map((option) => (
          <OptionSwitch key={option.id} {...option} />
        ))}
        <WeatherLegend className="border-0 bg-transparent px-0 roomy:hidden [&>p]:block" />
      </PopoverContent>
    </Popover>
  )
}
