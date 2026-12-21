import { useId } from 'react'
import { useFormContext } from 'react-hook-form'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { SelectedLocation } from '@/types/location'
import { useRevalidateDeparture } from '../hooks/use-revalidate-departure'
import type { TripFormValues } from '../schemas'

const UNITED_STATES_TIME_ZONES = [
  { id: 'America/New_York', label: 'Eastern' },
  { id: 'America/Chicago', label: 'Central' },
  { id: 'America/Denver', label: 'Mountain' },
  { id: 'America/Phoenix', label: 'Arizona' },
  { id: 'America/Los_Angeles', label: 'Pacific' },
  { id: 'America/Anchorage', label: 'Alaska' },
  { id: 'Pacific/Honolulu', label: 'Hawaii' },
]

export function TimeZoneField({ origin }: { origin: SelectedLocation }) {
  const { setValue } = useFormContext<TripFormValues>()
  const revalidateDeparture = useRevalidateDeparture()
  const triggerId = useId()

  const changeTimeZone = (timezone: string) => {
    setValue('origin', { ...origin, timezone }, { shouldDirty: true, shouldValidate: true })
    revalidateDeparture()
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={triggerId}>Origin time zone</Label>
      <Select value={origin.timezone ?? ''} onValueChange={changeTimeZone}>
        <SelectTrigger id={triggerId}>
          <SelectValue placeholder="Not provided. Choose one" />
        </SelectTrigger>
        <SelectContent>
          {UNITED_STATES_TIME_ZONES.map(({ id, label }) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
