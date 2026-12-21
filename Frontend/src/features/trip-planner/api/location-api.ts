import { requestData } from '@/lib/api/client'
import type { LocationSearchResult } from '@/types/location'

export function searchLocations(query: string, signal: AbortSignal): Promise<LocationSearchResult> {
  return requestData<LocationSearchResult>({
    url: '/geocoding/autocomplete/',
    params: { query },
    signal,
  })
}
