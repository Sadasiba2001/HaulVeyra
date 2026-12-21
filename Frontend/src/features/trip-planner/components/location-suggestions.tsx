import { AttributionList } from '@/components/common/attribution-list'
import { LoadingState } from '@/components/common/loading-state'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api/api-error'
import { formatAddress } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { LocationSuggestion } from '@/types/location'
import type { LocationSearchState } from '../hooks/use-location-search'
import { getOptionId } from '../utils/option-id'

interface LocationSuggestionsProps {
  listId: string
  label: string
  search: LocationSearchState
  activeIndex: number
  onHighlight: (index: number) => void
  onSelect: (suggestion: LocationSuggestion) => void
}

function describeSearchError(error: Error): string {
  if (error instanceof ApiError && error.status === 429) {
    const seconds = error.retryAfterSeconds
    return seconds
      ? `Too many searches. Try again in ${seconds} seconds.`
      : 'Too many searches. Wait a moment, then try again.'
  }
  return error.message
}

export function LocationSuggestions({
  listId,
  label,
  search,
  activeIndex,
  onHighlight,
  onSelect,
}: LocationSuggestionsProps) {
  if (search.status === 'idle') return null
  if (search.status === 'loading') return <LoadingState label="Searching locations" rows={3} />

  if (search.status === 'error') {
    return (
      <div className="grid gap-2">
        <p role="alert" className="p-1 text-sm">
          {describeSearchError(search.error)}
        </p>
        <Button
          type="button"
          variant="outline"
          onMouseDown={(event) => event.preventDefault()}
          onClick={search.retry}
        >
          Search again
        </Button>
      </div>
    )
  }

  const { locations, attributions } = search.result

  if (locations.length === 0) {
    return (
      <p role="status" className="p-1 text-sm">
        No matching places in the United States. Try a city, state or full address.
      </p>
    )
  }

  return (
    <>
      <ul id={listId} role="listbox" aria-label={`${label} suggestions`} className="grid">
        {locations.map((location, index) => {
          const address = formatAddress(location.formatted_address)
          const region = [location.city, location.state].filter(Boolean).join(', ')
          const detail = [address, region].find((text) => text && text !== location.name)

          return (
            <li
              key={`${location.formatted_address}${location.latitude}${location.longitude}`}
              id={getOptionId(listId, index)}
              role="option"
              aria-selected={index === activeIndex}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => onHighlight(index)}
              onClick={() => onSelect(location)}
              className={cn(
                'grid min-h-11 cursor-pointer content-center rounded-md px-3 py-1.5 text-sm',
                index === activeIndex && 'bg-muted',
              )}
            >
              <span className="font-bold">{location.name ?? address}</span>
              {detail && location.name && (
                <span className="text-[0.8125rem] text-muted-foreground">{detail}</span>
              )}
            </li>
          )
        })}
      </ul>
      <AttributionList attributions={attributions} />
    </>
  )
}
