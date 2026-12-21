import { useId, useState } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { FieldMessage } from '@/components/common/field-message'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatCalendarDate, formatZonedTime } from '@/lib/format'
import { listLocalDates, resolveLocalTime } from '@/lib/time-zone'
import { useRevalidateDeparture } from '../hooks/use-revalidate-departure'
import type { TripFormValues } from '../schemas'
import { PLANNING_WINDOW_DAYS } from '../utils/departure'
import { DepartureOccurrenceField } from './departure-occurrence-field'
import { TimeZoneField } from './time-zone-field'

function describeTimeZone(timeZone: string | undefined, instant: Date): string {
  if (!timeZone) return 'Choose an origin first. The departure uses its local time.'
  return `Local time at the origin: ${formatZonedTime(instant, timeZone).zone} (${timeZone})`
}

export function DepartureField() {
  const { control, formState, register } = useFormContext<TripFormValues>()
  const [origin, date, time] = useWatch({
    control,
    name: ['origin', 'departureDate', 'departureTime'],
  })
  const [now, setNow] = useState(() => new Date())
  const revalidateDeparture = useRevalidateDeparture()
  const dateId = useId()
  const timeId = useId()
  const messageId = useId()

  const { departureDate: dateError, departureTime: timeError } = formState.errors
  const timeZone = origin?.timezone ?? undefined
  const resolution = timeZone ? resolveLocalTime(date, time, timeZone) : null
  const instant = resolution?.status === 'resolved' ? resolution.instant : now

  return (
    <div className="grid gap-3">
      {origin?.needsTimeZoneChoice && <TimeZoneField origin={origin} />}
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
        <div className="grid gap-2">
          <Label htmlFor={dateId}>Departure date</Label>
          <Controller
            control={control}
            name="departureDate"
            render={({ field }) => (
              <Select
                value={field.value}
                disabled={!timeZone}
                onOpenChange={(isOpen) => (isOpen ? setNow(new Date()) : field.onBlur())}
                onValueChange={(value) => {
                  field.onChange(value)
                  revalidateDeparture()
                }}
              >
                <SelectTrigger
                  id={dateId}
                  ref={field.ref}
                  aria-invalid={Boolean(dateError)}
                  aria-describedby={messageId}
                >
                  <SelectValue placeholder="Choose">
                    {field.value && formatCalendarDate(field.value)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {timeZone &&
                    listLocalDates(now, PLANNING_WINDOW_DAYS, timeZone).map((option) => (
                      <SelectItem key={option} value={option}>
                        {formatCalendarDate(option)}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={timeId}>Departure time</Label>
          <Input
            id={timeId}
            type="time"
            readOnly={!timeZone}
            className="read-only:opacity-50"
            aria-invalid={Boolean(timeError)}
            aria-describedby={messageId}
            {...register('departureTime', { onChange: revalidateDeparture })}
          />
        </div>
      </div>
      <FieldMessage
        id={messageId}
        error={dateError?.message ?? timeError?.message}
        hint={describeTimeZone(timeZone, instant)}
      />
      {timeZone && resolution?.status === 'ambiguous' && (
        <DepartureOccurrenceField
          earlier={resolution.earlier}
          later={resolution.later}
          timeZone={timeZone}
        />
      )}
    </div>
  )
}
