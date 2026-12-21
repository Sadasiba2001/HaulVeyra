import { useQuery } from '@tanstack/react-query'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { usePreferencesStore } from '@/stores/preferences-store'
import type { Coordinates } from '@/types/api'
import type { LocationSearchResult } from '@/types/location'
import { searchLocations } from '../api/location-api'
import { readCoordinates } from '../utils/coordinates'
import { toPointLocation } from '../utils/location'
import { useReverseGeocoding } from './use-reverse-geocoding'

const MINIMUM_QUERY_LENGTH = 3
const MAXIMUM_QUERY_LENGTH = 200
const DEBOUNCE_MS = 300

export type LocationSearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'hint'; message: string }
  | { status: 'error'; error: Error; retry: () => void }
  | { status: 'success'; result: LocationSearchResult; coordinates?: Coordinates }

interface LocationSearchOptions {
  isActive: boolean
  near: Coordinates | null
}

function normalizeQuery(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, MAXIMUM_QUERY_LENGTH)
}

export function useLocationSearch(
  text: string,
  { isActive, near }: LocationSearchOptions,
): LocationSearchState {
  const country = usePreferencesStore((state) => state.country)
  const query = normalizeQuery(text)
  const debouncedQuery = useDebouncedValue(query, DEBOUNCE_MS)
  const isSettled = debouncedQuery === query
  const typed = readCoordinates(query)
  const isSearchable = isActive && query.length >= MINIMUM_QUERY_LENGTH
  const coordinates = typed.status === 'valid' ? typed.coordinates : null

  const search = useQuery({
    queryKey: ['location-search', country, debouncedQuery, near?.latitude, near?.longitude],
    queryFn: ({ signal }) => searchLocations({ query: debouncedQuery, country, near }, signal),
    enabled: isSearchable && isSettled && typed.status === 'none',
  })
  const point = useReverseGeocoding(isSearchable && isSettled ? coordinates : null)

  if (!isSearchable) return { status: 'idle' }
  if (typed.status === 'incomplete') return { status: 'hint', message: typed.message }

  const lookup = coordinates ? point : search
  if (!isSettled || lookup.isPending || (lookup.isError && lookup.isFetching)) {
    return { status: 'loading' }
  }
  if (lookup.isError) {
    return { status: 'error', error: lookup.error, retry: () => void lookup.refetch() }
  }
  if (coordinates && point.data) {
    const result = {
      ...point.data,
      locations: [toPointLocation(point.data)],
      missing_house_number: null,
    }
    return { status: 'success', result, coordinates }
  }
  return search.data ? { status: 'success', result: search.data } : { status: 'loading' }
}
