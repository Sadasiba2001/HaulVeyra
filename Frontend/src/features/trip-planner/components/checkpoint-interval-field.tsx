import { useId } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useUnits } from '@/hooks/use-units'
import { CHECKPOINT_INTERVAL_OPTIONS, type TripFormValues } from '../schemas'

export function CheckpointIntervalField() {
  const { control } = useFormContext<TripFormValues>()
  const units = useUnits()
  const labelId = useId()

  return (
    <div className="grid gap-2">
      <p id={labelId} className="text-sm leading-none font-bold">
        Checkpoint spacing
      </p>
      <Controller
        control={control}
        name="checkpointIntervalMiles"
        render={({ field }) => (
          <ToggleGroup
            type="single"
            aria-labelledby={labelId}
            value={field.value}
            onValueChange={(value) => value && field.onChange(value)}
          >
            {CHECKPOINT_INTERVAL_OPTIONS.map((interval) => (
              <ToggleGroupItem key={interval} value={interval}>
                {units.format(Number(interval), 'distance')}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      />
      <p className="text-[0.8125rem] text-muted-foreground">
        How often the weather is checked along each route.
      </p>
    </div>
  )
}
