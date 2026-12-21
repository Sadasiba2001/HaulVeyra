import { skipToken, useQuery } from '@tanstack/react-query'
import type { Coordinates } from '@/types/api'
import { findLocation } from '../api/location-api'

const UNUSED_RESULT_TTL_MS = 60_000

export function useReverseGeocoding(coordinates: Coordinates | null) {
  return useQuery({
    queryKey: ['reverse-geocoding', coordinates?.latitude, coordinates?.longitude],
    queryFn: coordinates ? ({ signal }) => findLocation(coordinates, signal) : skipToken,
    staleTime: Infinity,
    gcTime: UNUSED_RESULT_TTL_MS,
  })
}
