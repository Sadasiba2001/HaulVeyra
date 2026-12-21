import { useIsPlanningTrip } from '../hooks/use-is-planning-trip'
import { CountrySelect } from './country-select'

export function TripPanelActions() {
  return useIsPlanningTrip() ? <CountrySelect /> : null
}
