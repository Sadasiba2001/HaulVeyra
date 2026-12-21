import type { CountryCode } from '@/config/countries'
import { requestData } from '@/lib/api/client'
import type { Coordinates } from '@/types/api'
import type { LocationSearchResult, ReverseGeocodingResult } from '@/types/location'

export interface LocationQuery {
  query: string
  country: CountryCode
  near: Coordinates | null
}

export function searchLocations(
  { query, country, near }: LocationQuery,
  signal: AbortSignal,
): Promise<LocationSearchResult> {
  return requestData<LocationSearchResult>({
    url: '/geocoding/autocomplete/',
    params: {
      query,
      country,
      near_latitude: near?.latitude,
      near_longitude: near?.longitude,
    },
    signal,
  })
}

export function findLocation(
  { latitude, longitude }: Coordinates,
  signal: AbortSignal,
): Promise<ReverseGeocodingResult> {
  return requestData<ReverseGeocodingResult>({
    url: '/geocoding/reverse/',
    params: { latitude, longitude },
    signal,
  })
}
