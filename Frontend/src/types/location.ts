import type { Attribution, Coordinates } from './api'

export type LocationType =
  | 'address'
  | 'airport'
  | 'area'
  | 'city'
  | 'district'
  | 'industrial'
  | 'place'
  | 'postcode'
  | 'state'
  | 'station'
  | 'street'

export type TripEnd = 'origin' | 'destination'

export type LocationMatch = 'full' | 'partial'

export interface LocationSuggestion extends Coordinates {
  name: string | null
  formatted_address: string
  city: string | null
  district: string | null
  state: string | null
  postcode: string | null
  country: string | null
  country_code: string | null
  timezone: string | null
  type: LocationType
  match?: LocationMatch | null
}

export interface LocationSearchResult {
  provider: 'geoapify' | 'photon'
  locations: LocationSuggestion[]
  missing_house_number: string | null
  attributions: Attribution[]
}

export interface ReverseGeocodingResult {
  provider: 'geoapify' | 'photon'
  location: LocationSuggestion
  nearest_address: (Coordinates & { distance_meters: number }) | null
  attributions: Attribution[]
}

export interface SelectedLocation extends LocationSuggestion {
  needsTimeZoneChoice: boolean
}
