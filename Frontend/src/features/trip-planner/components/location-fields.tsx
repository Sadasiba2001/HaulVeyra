import { ArrowUpDown, CircleDot, MapPin } from 'lucide-react'
import { useController, useFormContext } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import type { SelectedLocation, TripEnd } from '@/types/location'
import { useLocationSelection } from '../hooks/use-location-selection'
import type { TripFormValues } from '../schemas'
import { CountrySelect } from './country-select'
import { LocationAutocomplete } from './location-autocomplete'

export function LocationFields() {
  const { control } = useFormContext<TripFormValues>()
  const origin = useController({ control, name: 'origin' })
  const destination = useController({ control, name: 'destination' })
  const { changeLocation, showTripEnds, swapLocations } = useLocationSelection()

  const changeFromSearch = (end: TripEnd) => (location: SelectedLocation | null) => {
    changeLocation(end, location)
    if (location) showTripEnds()
  }

  return (
    <div className="grid gap-3">
      <CountrySelect />
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <div className="grid gap-3">
          <LocationAutocomplete
            end="origin"
            label="Origin"
            icon={CircleDot}
            value={origin.field.value}
            near={destination.field.value}
            error={origin.fieldState.error?.message}
            inputRef={origin.field.ref}
            onChange={changeFromSearch('origin')}
            onBlur={origin.field.onBlur}
          />
          <LocationAutocomplete
            end="destination"
            label="Destination"
            icon={MapPin}
            value={destination.field.value}
            near={origin.field.value}
            error={destination.fieldState.error?.message}
            inputRef={destination.field.ref}
            onChange={changeFromSearch('destination')}
            onBlur={destination.field.onBlur}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Swap origin and destination"
          className="mt-15.5"
          disabled={!origin.field.value && !destination.field.value}
          onClick={swapLocations}
        >
          <ArrowUpDown />
        </Button>
      </div>
    </div>
  )
}
