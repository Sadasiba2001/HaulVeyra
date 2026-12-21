import { useId } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { CHECKPOINT_INTERVALS_MILES, type TripSettingsInput } from '../schemas'

export function CheckpointIntervalField() {
  const { control } = useFormContext<TripSettingsInput>()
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
            {CHECKPOINT_INTERVALS_MILES.map((interval) => (
              <ToggleGroupItem key={interval} value={interval}>
                {interval} mi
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
