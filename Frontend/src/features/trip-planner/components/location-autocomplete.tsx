import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { LocateFixed, MapPinned, X, type LucideIcon } from 'lucide-react'
import { FieldMessage } from '@/components/common/field-message'
import { IconButton } from '@/components/common/icon-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TABLET_QUERY } from '@/config/breakpoints'
import { useMediaQuery } from '@/hooks/use-media-query'
import { formatAddress } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import type { Coordinates } from '@/types/api'
import type { LocationSuggestion, SelectedLocation, TripEnd } from '@/types/location'
import { useCurrentLocation } from '../hooks/use-current-location'
import { useLocationSearch } from '../hooks/use-location-search'
import { toSelectedLocation } from '../utils/location'
import { getOptionId } from '../utils/option-id'
import { LocationSuggestions } from './location-suggestions'

const ACTION_CLASS_NAME = 'h-9 w-8 rounded-md text-muted-foreground hover:text-foreground'

interface LocationAutocompleteProps {
  end: TripEnd
  label: string
  icon: LucideIcon
  value: SelectedLocation | null
  near: Coordinates | null
  error?: string
  inputRef: Ref<HTMLInputElement>
  labelAction?: ReactNode
  onChange: (location: SelectedLocation | null) => void
  onBlur: () => void
}

export function LocationAutocomplete({
  end,
  label,
  icon: Icon,
  value,
  near,
  error,
  inputRef,
  labelAction,
  onChange,
  onBlur,
}: LocationAutocompleteProps) {
  const isPhone = !useMediaQuery(TABLET_QUERY)
  const [draft, setDraft] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const startPicking = useLocationPickerStore((state) => state.startPicking)
  const { locate, isLocating, problem: locationProblem } = useCurrentLocation(end)
  const anchorRef = useRef<HTMLDivElement>(null)
  const inputId = useId()
  const listId = useId()
  const messageId = useId()

  const text = value ? formatAddress(value.formatted_address) : draft
  const search = useLocationSearch(draft, { isActive: isOpen && !value, near })
  const isExpanded = search.status !== 'idle'
  const suggestions = search.status === 'success' ? search.result.locations : []
  const activeSuggestion = suggestions[activeIndex]

  const changeText = (nextText: string) => {
    if (value) onChange(null)
    setDraft(nextText)
    setActiveIndex(0)
    setIsOpen(true)
  }

  const selectSuggestion = (suggestion: LocationSuggestion) => {
    onChange(toSelectedLocation(suggestion))
    setDraft('')
    setIsOpen(false)
  }

  const moveHighlight = (step: number) => {
    setIsOpen(true)
    if (suggestions.length > 0) {
      setActiveIndex((index) => (index + step + suggestions.length) % suggestions.length)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveHighlight(event.key === 'ArrowDown' ? 1 : -1)
    }
    if (event.key === 'Enter' && isExpanded) {
      event.preventDefault()
      if (activeSuggestion) selectSuggestion(activeSuggestion)
      if (search.status === 'error') search.retry()
    }
  }

  return (
    <div className="grid min-w-0 gap-2 max-md:gap-0">
      <div className="flex min-h-5 items-center justify-between gap-2 max-md:contents">
        <Label className="max-md:sr-only" htmlFor={inputId}>
          {label}
        </Label>
        {labelAction}
      </div>
      <Popover open={isExpanded} onOpenChange={setIsOpen}>
        <PopoverAnchor asChild>
          <div
            ref={anchorRef}
            className={cn(
              'relative',
              end === 'origin' &&
                'max-md:after:absolute max-md:after:inset-x-0 max-md:after:bottom-0 max-md:after:mr-2 max-md:after:ml-11 max-md:after:border-b max-md:after:border-border',
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground max-md:top-4 max-md:size-5',
                end === 'destination' && 'max-md:text-accent-text',
              )}
            />
            <Input
              id={inputId}
              ref={inputRef}
              role="combobox"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={isPhone ? label : 'Place or coordinates'}
              className={cn(
                'truncate pl-9',
                text ? 'pr-27' : 'pr-19',
                'max-md:h-13 max-md:rounded-xl max-md:border-transparent max-md:bg-transparent max-md:pl-11 max-md:aria-invalid:border-destructive',
                text ? 'max-md:pr-22' : 'max-md:pr-12',
              )}
              value={text}
              aria-autocomplete="list"
              aria-expanded={isExpanded}
              aria-controls={suggestions.length > 0 ? listId : undefined}
              aria-activedescendant={activeSuggestion && getOptionId(listId, activeIndex)}
              aria-invalid={Boolean(error)}
              aria-describedby={messageId}
              onChange={(event) => changeText(event.target.value)}
              onClick={() => setIsOpen(true)}
              onKeyDown={handleKeyDown}
              onBlur={() => {
                if (text) onBlur()
              }}
            />
            <div className="absolute inset-y-0 right-1 flex items-center">
              {text && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Clear ${label.toLowerCase()}`}
                  className={cn(ACTION_CLASS_NAME, 'max-md:size-11')}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => changeText('')}
                >
                  <X />
                </Button>
              )}
              {isPhone ? (
                <LocationOptions
                  label={label}
                  isLocating={isLocating}
                  onLocate={locate}
                  onPick={() => startPicking(end)}
                />
              ) : (
                <>
                  <IconButton
                    label={`Use my location as the ${end}`}
                    icon={LocateFixed}
                    aria-busy={isLocating}
                    className={cn(ACTION_CLASS_NAME, isLocating && 'animate-pulse')}
                    onClick={locate}
                  />
                  <IconButton
                    label={`Choose the ${end} on the map`}
                    icon={MapPinned}
                    className={ACTION_CLASS_NAME}
                    onClick={() => startPicking(end)}
                  />
                </>
              )}
            </div>
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          aria-label={`${label} search`}
          className="max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) overflow-y-auto p-2"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onInteractOutside={(event) => {
            if (event.target instanceof Node && anchorRef.current?.contains(event.target)) {
              event.preventDefault()
            }
          }}
        >
          <LocationSuggestions
            listId={listId}
            label={label}
            search={search}
            activeIndex={activeIndex}
            onHighlight={setActiveIndex}
            onSelect={selectSuggestion}
            onChooseOnMap={() => {
              setIsOpen(false)
              startPicking(end)
            }}
          />
        </PopoverContent>
      </Popover>
      <div className="contents max-md:[&>p]:px-3 max-md:[&>p]:pb-2">
        <FieldMessage id={messageId} error={error} hint={value ? undefined : locationProblem} />
      </div>
    </div>
  )
}

interface LocationOptionsProps {
  label: string
  isLocating: boolean
  onLocate: () => void
  onPick: () => void
}
function LocationOptions({ label, isLocating, onLocate, onPick }: LocationOptionsProps) {
  const [showOptions, setShowOptions] = useState(false)
  return (
    <Popover open={showOptions} onOpenChange={setShowOptions}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`${label} location options`}
          aria-busy={isLocating}
          className="text-muted-foreground"
        >
          <MapPinned className={cn('size-4.5', isLocating && 'animate-pulse')} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 gap-0 p-1" aria-label={`${label} options`}>
        <Button
          type="button"
          variant="ghost"
          className="justify-start"
          onClick={() => {
            setShowOptions(false)
            onLocate()
          }}
        >
          <LocateFixed /> Use my location
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="justify-start"
          onClick={() => {
            setShowOptions(false)
            onPick()
          }}
        >
          <MapPinned /> Choose on map
        </Button>
      </PopoverContent>
    </Popover>
  )
}
