import { ArrowUpDown, CircleDot, MapPin } from 'lucide-react'
import { useController, useFormContext } from 'react-hook-form'
import { Button } from '@/components/ui/button'
import type { SelectedLocation, TripEnd } from '@/types/location'
import { useLocationSelection } from '../hooks/use-location-selection'
import type { TripFormValues } from '../schemas'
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
    <div className="relative grid gap-4 max-md:gap-0 max-md:rounded-2xl max-md:border max-md:bg-card max-md:pr-13 max-md:before:absolute max-md:before:top-10 max-md:before:left-[1.344rem] max-md:before:h-6 max-md:before:border-l-2 max-md:before:border-dotted max-md:before:border-muted-foreground/60">
      <LocationAutocomplete
        end="origin"
        label="Origin"
        icon={CircleDot}
        value={origin.field.value}
        near={destination.field.value}
        error={origin.fieldState.error?.message}
        inputRef={origin.field.ref}
        labelAction={
          <Button
            type="button"
            variant="ghost"
            aria-label="Swap origin and destination"
            className="relative -my-1 -mr-2 h-7 gap-1.5 px-2 text-muted-foreground after:absolute after:inset-x-0 after:-inset-y-2 hover:text-foreground max-md:absolute max-md:top-1/2 max-md:right-1.5 max-md:m-0 max-md:size-11 max-md:-translate-y-1/2 max-md:rounded-full max-md:border-border max-md:bg-background max-md:after:hidden"
            disabled={!origin.field.value && !destination.field.value}
            onClick={swapLocations}
          >
            <ArrowUpDown />
            <span className="hidden md:inline">Swap</span>
          </Button>
        }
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
  )
}
