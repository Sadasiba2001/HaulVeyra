import { isSupportedTimeZone } from '@/lib/time-zone'
import type { Coordinates } from '@/types/api'
import type { LocationSuggestion, SelectedLocation } from '@/types/location'

const COMPARED_DECIMAL_PLACES = 5

export function toSelectedLocation(suggestion: LocationSuggestion): SelectedLocation {
  const { timezone } = suggestion
  const isKnown = timezone !== null && isSupportedTimeZone(timezone)
  return { ...suggestion, timezone: isKnown ? timezone : null, needsTimeZoneChoice: !isKnown }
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
