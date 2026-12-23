import { useId, useState } from 'react'
import { CalendarDays, Clock } from 'lucide-react'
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
import type { SelectedLocation } from '@/types/location'
import { listLocalDates, resolveLocalTime } from '@/lib/time-zone'
import { useRevalidateDeparture } from '../hooks/use-revalidate-departure'
import type { TripFormValues } from '../schemas'
import { PLANNING_WINDOW_DAYS } from '../utils/departure'
import { DepartureOccurrenceField } from './departure-occurrence-field'
import { TimeZoneField } from './time-zone-field'

function describeTimeZone(origin: SelectedLocation | null, instant: Date): string {
  if (!origin?.timezone) return 'Choose an origin to set the local time.'
  const zone = formatZonedTime(instant, origin.timezone).zone
  const place = origin.city ?? origin.name
  return place ? `Local time in ${place} (${zone})` : `Local time at the origin (${zone})`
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
    <div className="grid gap-4">
      {origin?.needsTimeZoneChoice && <TimeZoneField origin={origin} />}
      <div className="grid gap-1.5">
        <div className="grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,1fr)_8.5rem]">
          <div className="grid gap-2">
            <Label htmlFor={dateId} className="min-h-5">
              Departure date
            </Label>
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
                    className="justify-start max-[360px]:text-sm max-md:px-2 max-[390px]:[&>svg]:hidden [&>svg:last-child]:hidden"
                    aria-invalid={Boolean(dateError)}
                    aria-describedby={messageId}
                  >
                    <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
                    <SelectValue placeholder="Select date">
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
            <Label htmlFor={timeId} className="min-h-5">
              Time
            </Label>
            <div className="relative">
              <Clock
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground max-[360px]:hidden"
              />
              <Input
                id={timeId}
                type="time"
                readOnly={!timeZone}
                className="pl-9 read-only:opacity-50 max-[360px]:px-1.5"
                aria-label="Departure time"
                aria-invalid={Boolean(timeError)}
                aria-describedby={messageId}
                {...register('departureTime', { onChange: revalidateDeparture })}
              />
            </div>
          </div>
        </div>
        <FieldMessage
          id={messageId}
          error={dateError?.message ?? timeError?.message}
          hint={describeTimeZone(origin, instant)}
        />
      </div>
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
