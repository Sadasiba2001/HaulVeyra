import { useFormContext } from 'react-hook-form'
import { COUNTRIES, findCountry, type CountryCode, type MapBounds } from '@/config/countries'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { useMapStore } from '@/stores/map-store'
import { usePreferencesStore } from '@/stores/preferences-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { Coordinates } from '@/types/api'
import type { SelectedLocation, TripEnd } from '@/types/location'
import type { TripFormValues } from '../schemas'
import type { TripEnds } from '../utils/location'
import { useRevalidateDeparture } from './use-revalidate-departure'

const TRIP_ENDS = ['origin', 'destination'] as const satisfies readonly TripEnd[]

const CITY_ZOOM = 9

function getBounds(first: Coordinates, second: Coordinates): MapBounds {
  const longitudes = [first.longitude, second.longitude]
  const latitudes = [first.latitude, second.latitude]
  return [
    Math.min(...longitudes),
    Math.min(...latitudes),
    Math.max(...longitudes),
    Math.max(...latitudes),
  ]
}

export function useLocationSelection() {
  const { clearErrors, getValues, setValue, trigger } = useFormContext<TripFormValues>()
  const revalidateDeparture = useRevalidateDeparture()
  const setCountry = usePreferencesStore((state) => state.setCountry)
  const moveCamera = useMapStore((state) => state.moveCamera)
  const editTrip = useWorkspaceStore((state) => state.editTrip)

  const readEnds = (): TripEnds => {
    const [origin, destination] = getValues(TRIP_ENDS)
    return { origin, destination }
  }

  const applyEnds = (changes: Partial<TripEnds>) => {
    for (const end of TRIP_ENDS) {
      const location = changes[end]
      if (location !== undefined) setValue(end, location, { shouldDirty: true })
    }
    const { origin, destination } = readEnds()
    if (origin && destination) void trigger(TRIP_ENDS)
    else clearErrors(TRIP_ENDS)
    if (changes.origin) revalidateDeparture()
  }

  const changeLocation = (end: TripEnd, location: SelectedLocation | null) => {
    applyEnds({ [end]: location })
    const country = findCountry(location?.country_code ?? null)
    if (country) setCountry(country.code)
    editTrip()

    const { pickingEnd, point, close } = useLocationPickerStore.getState()
    if (pickingEnd === end || (point && (point.end ?? end) === end)) close()
  }

  const showTripEnds = () => {
    const { origin, destination } = readEnds()
    const [only] = [origin, destination].filter((location) => location !== null)
    if (origin && destination) moveCamera({ bounds: getBounds(origin, destination) })
    else if (only) moveCamera({ center: only, zoom: CITY_ZOOM })
  }

  const swapLocations = () => {
    const { origin, destination } = readEnds()
    applyEnds({ origin: destination, destination: origin })
    useLocationPickerStore.getState().close()
  }

  const changeCountry = (code: CountryCode) => {
    const ends = readEnds()
    const isElsewhere = (end: TripEnd) => ends[end] && ends[end].country_code !== code
    applyEnds(Object.fromEntries(TRIP_ENDS.filter(isElsewhere).map((end) => [end, null])))
    setCountry(code)
    useLocationPickerStore.getState().close()
    moveCamera({ bounds: COUNTRIES[code].mapBounds })
  }

  const restoreCountry = () => {
    const { origin, destination } = readEnds()
    const country = findCountry((origin ?? destination)?.country_code ?? null)
    if (country) setCountry(country.code)
    useLocationPickerStore.getState().close()
  }

  return { changeLocation, showTripEnds, swapLocations, changeCountry, restoreCountry }
}
