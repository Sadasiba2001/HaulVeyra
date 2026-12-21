import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { usePreferencesStore } from '@/stores/preferences-store'

const UNIT_OPTIONS = {
  imperial: { text: 'mi, lb', label: 'Use kilometers and kilograms', next: 'metric' },
  metric: { text: 'km, kg', label: 'Use miles and pounds', next: 'imperial' },
} as const

export function UnitToggle() {
  const units = usePreferencesStore((state) => state.units)
  const setUnits = usePreferencesStore((state) => state.setUnits)
  const { text, label, next } = UNIT_OPTIONS[units]

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          aria-label={label}
          className="px-2 font-mono text-xs font-normal"
          onClick={() => setUnits(next)}
        >
          {text}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
