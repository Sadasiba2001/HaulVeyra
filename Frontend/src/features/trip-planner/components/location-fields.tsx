import { ArrowUpDown, CircleDot, MapPin } from 'lucide-react'
import { useController, useFormContext } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import type { SelectedLocation } from '@/types/location'
import { useRevalidateDeparture } from '../hooks/use-revalidate-departure'
import type { TripFormValues } from '../schemas'
import { LocationAutocomplete } from './location-autocomplete'

export function LocationFields() {
  const { control, clearErrors, setValue, trigger } = useFormContext<TripFormValues>()
  const origin = useController({ control, name: 'origin' })
  const destination = useController({ control, name: 'destination' })
  const revalidateDeparture = useRevalidateDeparture()

  const revalidateLocations = (from: SelectedLocation | null, to: SelectedLocation | null) => {
    if (from && to) void trigger(['origin', 'destination'])
    else clearErrors(['origin', 'destination'])
  }

  const changeOrigin = (location: SelectedLocation | null) => {
    origin.field.onChange(location)
    revalidateLocations(location, destination.field.value)
    if (location) revalidateDeparture()
  }

  const changeDestination = (location: SelectedLocation | null) => {
    destination.field.onChange(location)
    revalidateLocations(origin.field.value, location)
  }

  const swapLocations = () => {
    const from = destination.field.value
    const to = origin.field.value
    setValue('origin', from, { shouldDirty: true })
    setValue('destination', to, { shouldDirty: true })
    revalidateLocations(from, to)
    if (from) revalidateDeparture()
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <div className="grid gap-3">
        <LocationAutocomplete
          label="Origin"
          icon={CircleDot}
          value={origin.field.value}
          error={origin.fieldState.error?.message}
          inputRef={origin.field.ref}
          onChange={changeOrigin}
          onBlur={origin.field.onBlur}
        />
        <LocationAutocomplete
          label="Destination"
          icon={MapPin}
          value={destination.field.value}
          error={destination.fieldState.error?.message}
          inputRef={destination.field.ref}
          onChange={changeDestination}
          onBlur={destination.field.onBlur}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Swap origin and destination"
        disabled={!origin.field.value && !destination.field.value}
        onClick={swapLocations}
      >
        <ArrowUpDown />
      </Button>
    </div>
  )
}
