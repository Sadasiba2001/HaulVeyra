import { useId } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { FieldMessage } from '@/components/common/field-message'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { formatZonedTime } from '@/lib/format'
import type { TripFormValues } from '../schemas'

interface DepartureOccurrenceFieldProps {
  earlier: Date
  later: Date
  timeZone: string
}

export function DepartureOccurrenceField({
  earlier,
  later,
  timeZone,
}: DepartureOccurrenceFieldProps) {
  const { control } = useFormContext<TripFormValues>()
  const { field, fieldState } = useController({ control, name: 'departureOccurrence' })
  const messageId = useId()
  const options = [
    { value: 'earlier', instant: earlier },
    { value: 'later', instant: later },
  ]

  return (
    <div className="grid gap-2">
      <ToggleGroup
        type="single"
        aria-label="Which departure time"
        aria-describedby={messageId}
        value={field.value}
        onValueChange={(value) => value && field.onChange(value)}
      >
        {options.map(({ value, instant }) => {
          const { time, zone } = formatZonedTime(instant, timeZone)
          return (
            <ToggleGroupItem key={value} value={value}>
              {time} {zone}
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
      <FieldMessage
        id={messageId}
        error={fieldState.error?.message}
        hint="Clocks go back on this date, so this time happens twice."
      />
    </div>
  )
}
