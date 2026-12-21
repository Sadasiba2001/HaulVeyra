import { AttributionList } from '@/components/common/attribution-list'
import { LoadingState } from '@/components/common/loading-state'
import { Button } from '@/components/ui/button'
import { COUNTRIES } from '@/config/countries'
import { cn } from '@/lib/utils'
import { usePreferencesStore } from '@/stores/preferences-store'
import type { LocationSuggestion } from '@/types/location'
import type { LocationSearchState } from '../hooks/use-location-search'
import { describeLookupError } from '../utils/lookup-error'
import { getOptionId } from '../utils/option-id'
import { describeCoordinates, describeSuggestion } from '../utils/suggestion-display'

interface LocationSuggestionsProps {
  listId: string
  label: string
  search: LocationSearchState
  activeIndex: number
  onHighlight: (index: number) => void
  onSelect: (suggestion: LocationSuggestion) => void
  onChooseOnMap: () => void
}

export function LocationSuggestions({
  listId,
  label,
  search,
  activeIndex,
  onHighlight,
  onSelect,
  onChooseOnMap,
}: LocationSuggestionsProps) {
  const country = COUNTRIES[usePreferencesStore((state) => state.country)]

  if (search.status === 'idle') return null
  if (search.status === 'loading') return <LoadingState label="Searching locations" rows={3} />

  if (search.status === 'hint') {
    return (
      <p role="status" className="p-1 text-sm">
        {search.message}
      </p>
    )
  }

  if (search.status === 'error') {
    return (
      <div className="grid gap-2">
        <p role="alert" className="p-1 text-sm">
          {describeLookupError(search.error)}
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

  const { result, coordinates } = search
  const { locations, attributions, missing_house_number: missingHouseNumber } = result

  if (locations.length === 0) {
    return (
      <p role="status" className="p-1 text-sm">
        No matching places in {country.nameInText}. Check the spelling, change the country, or
        choose a point on the map.
      </p>
    )
  }

  return (
    <>
      {missingHouseNumber && (
        <div role="status" className="grid gap-2 p-1 pb-2 text-sm">
          <p>
            House number {missingHouseNumber} was not found. Choose the closest result, or pick the
            exact point on the map.
          </p>
          <Button
            type="button"
            variant="outline"
            onMouseDown={(event) => event.preventDefault()}
            onClick={onChooseOnMap}
          >
            Choose on the map
          </Button>
        </div>
      )}
      <ul id={listId} role="listbox" aria-label={`${label} suggestions`} className="grid">
        {locations.map((location, index) => {
          const { title, detail, typeLabel, matchLabel, Icon } = describeSuggestion(location)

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
                'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 text-sm',
                index === activeIndex && 'bg-muted',
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span className="grid min-w-0 flex-1">
                <span className="font-bold wrap-anywhere">{title}</span>
                <span className="text-[0.8125rem] wrap-anywhere text-muted-foreground">
                  {coordinates ? describeCoordinates(coordinates) : detail}
                </span>
              </span>
              <span className="grid shrink-0 justify-items-end font-mono text-xs text-muted-foreground">
                <span>{coordinates ? 'Point' : typeLabel}</span>
                {matchLabel && (
                  <span>
                    {matchLabel}
                    <span className="sr-only"> match</span>
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <AttributionList attributions={attributions} />
    </>
  )
}
