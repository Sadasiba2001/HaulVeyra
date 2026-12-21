import { useQuery } from '@tanstack/react-query'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import type { LocationSearchResult } from '@/types/location'
import { searchLocations } from '../api/location-api'

export const MINIMUM_QUERY_LENGTH = 3
const MAXIMUM_QUERY_LENGTH = 200
const DEBOUNCE_MS = 300

export type LocationSearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: Error; retry: () => void }
  | { status: 'success'; result: LocationSearchResult }

function normalizeQuery(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase().slice(0, MAXIMUM_QUERY_LENGTH)
}

export function useLocationSearch(text: string, isActive: boolean): LocationSearchState {
  const query = normalizeQuery(text)
  const debouncedQuery = useDebouncedValue(query, DEBOUNCE_MS)
  const isSearchable = isActive && query.length >= MINIMUM_QUERY_LENGTH
  const isSettled = debouncedQuery === query

  const search = useQuery({
    queryKey: ['location-search', debouncedQuery],
    queryFn: ({ signal }) => searchLocations(debouncedQuery, signal),
    enabled: isSearchable && isSettled,
  })

  if (!isSearchable) return { status: 'idle' }
  if (!isSettled || search.isPending || (search.isError && search.isFetching))
    return { status: 'loading' }
  if (search.isError)
    return { status: 'error', error: search.error, retry: () => void search.refetch() }
  return { status: 'success', result: search.data }
}
