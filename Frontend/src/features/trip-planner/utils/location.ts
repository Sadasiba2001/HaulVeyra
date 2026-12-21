import { findCountry } from '@/config/countries'
import { isSupportedTimeZone } from '@/lib/time-zone'
import type { Coordinates } from '@/types/api'
import type {
  LocationSuggestion,
  ReverseGeocodingResult,
  SelectedLocation,
  TripEnd,
} from '@/types/location'

const COMPARED_DECIMAL_PLACES = 5
const AT_ADDRESS_METERS = 100

export const DIFFERENT_COUNTRIES_MESSAGE =
  'Origin and destination must be in the same country. Trips between countries are not supported.'
const SAME_PLACE_MESSAGE = 'Choose a destination that is different from the origin.'

export type TripEnds = Record<TripEnd, SelectedLocation | null>

export function toSelectedLocation(suggestion: LocationSuggestion): SelectedLocation {
  const { timezone } = suggestion
  const isKnown = timezone !== null && isSupportedTimeZone(timezone)
  return { ...suggestion, timezone: isKnown ? timezone : null, needsTimeZoneChoice: !isKnown }
}

export function toPointLocation({
  location,
  nearest_address: nearest,
}: ReverseGeocodingResult): LocationSuggestion {
  if (!nearest || nearest.distance_meters <= AT_ADDRESS_METERS) return location
  return { ...location, name: null, formatted_address: `Near ${location.formatted_address}` }
}

export function hasValidCoordinates({ latitude, longitude }: Coordinates): boolean {
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
}

export function isSamePlace(first: Coordinates, second: Coordinates): boolean {
  const round = (value: number) => value.toFixed(COMPARED_DECIMAL_PLACES)
  return (
    round(first.latitude) === round(second.latitude) &&
    round(first.longitude) === round(second.longitude)
  )
}

export function findTripEndsProblem({ origin, destination }: TripEnds): string | null {
  if (!origin || !destination) return null
  if (isSamePlace(origin, destination)) return SAME_PLACE_MESSAGE

  const countries = [origin, destination].map(({ country_code: code }) => findCountry(code))
  return countries.every(Boolean) && countries[0] !== countries[1]
    ? DIFFERENT_COUNTRIES_MESSAGE
    : null
}
