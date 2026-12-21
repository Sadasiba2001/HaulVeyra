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
}

export interface LocationSearchResult {
  provider: 'geoapify' | 'photon'
  locations: LocationSuggestion[]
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
