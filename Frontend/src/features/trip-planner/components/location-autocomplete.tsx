import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { LocateFixed, MapPinned, X, type LucideIcon } from 'lucide-react'
import { FieldMessage } from '@/components/common/field-message'
import { IconButton } from '@/components/common/icon-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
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
    <div className="grid gap-2">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={inputId}>{label}</Label>
        {labelAction}
      </div>
      <Popover open={isExpanded} onOpenChange={setIsOpen}>
        <PopoverAnchor asChild>
          <div ref={anchorRef} className="relative">
            <Icon
              aria-hidden="true"
              className="pointer-events-none absolute top-3.5 left-3 size-4 text-muted-foreground"
            />
            <Input
              id={inputId}
              ref={inputRef}
              role="combobox"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Place or coordinates"
              className={cn('truncate pl-9', text ? 'pr-27' : 'pr-19')}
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
                  className={ACTION_CLASS_NAME}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => changeText('')}
                >
                  <X />
                </Button>
              )}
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
      <FieldMessage id={messageId} error={error} hint={value ? undefined : locationProblem} />
    </div>
  )
}
