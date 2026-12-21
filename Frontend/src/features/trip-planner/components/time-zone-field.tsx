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
import { COUNTRIES, findCountry } from '@/config/countries'
import type { SelectedLocation } from '@/types/location'
import { useRevalidateDeparture } from '../hooks/use-revalidate-departure'
import type { TripFormValues } from '../schemas'

export function TimeZoneField({ origin }: { origin: SelectedLocation }) {
  const { setValue } = useFormContext<TripFormValues>()
  const revalidateDeparture = useRevalidateDeparture()
  const triggerId = useId()
  const { timeZones } = findCountry(origin.country_code) ?? COUNTRIES.US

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
          {timeZones.map(({ id, label }) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
