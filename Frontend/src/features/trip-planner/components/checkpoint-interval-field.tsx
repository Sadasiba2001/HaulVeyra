import { useId } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { FieldInfo } from '@/components/common/field-info'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useUnits } from '@/hooks/use-units'
import { CHECKPOINT_INTERVAL_OPTIONS, type TripFormValues } from '../schemas'

export function CheckpointIntervalField() {
  const { control } = useFormContext<TripFormValues>()
  const units = useUnits()
  const labelId = useId()

  return (
    <div className="grid gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2 max-[360px]:gap-1">
        <p
          id={labelId}
          className="text-sm leading-none font-bold max-[360px]:text-xs max-[360px]:tracking-tight min-[360px]:max-md:text-[0.8125rem]"
        >
          Checkpoint spacing
        </p>
        <FieldInfo label="About checkpoint spacing">
          How often the weather is checked along each route.
        </FieldInfo>
      </div>
      <Controller
        control={control}
        name="checkpointIntervalMiles"
        render={({ field }) => (
          <ToggleGroup
            type="single"
            className="max-md:gap-0 max-md:p-px"
            aria-labelledby={labelId}
            value={field.value}
            onValueChange={(value) => value && field.onChange(value)}
          >
            {CHECKPOINT_INTERVAL_OPTIONS.map((interval) => (
              <ToggleGroupItem
                className="max-[360px]:text-xs max-md:px-0.5 max-md:text-[0.8125rem]"
                key={interval}
                value={interval}
              >
                {units.format(Number(interval), 'distance')}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      />
    </div>
  )
}
