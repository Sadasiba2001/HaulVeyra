import type { Attribution, Coordinates } from './api'

export interface LocationSuggestion extends Coordinates {
  name: string | null
  formatted_address: string
  city: string | null
  state: string | null
  country: string | null
  timezone: string | null
}

export interface LocationSearchResult {
  provider: 'geoapify' | 'photon'
  locations: LocationSuggestion[]
  attributions: Attribution[]
}

export interface SelectedLocation extends LocationSuggestion {
  needsTimeZoneChoice: boolean
}
