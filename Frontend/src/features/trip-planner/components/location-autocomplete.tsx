import { useId, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import { FieldMessage } from '@/components/common/field-message'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { formatAddress } from '@/lib/format'
import type { LocationSuggestion, SelectedLocation } from '@/types/location'
import { useLocationSearch } from '../hooks/use-location-search'
import { toSelectedLocation } from '../utils/location'
import { getOptionId } from '../utils/option-id'
import { LocationSuggestions } from './location-suggestions'

interface LocationAutocompleteProps {
  label: string
  icon: LucideIcon
  value: SelectedLocation | null
  error?: string
  inputRef: Ref<HTMLInputElement>
  onChange: (location: SelectedLocation | null) => void
  onBlur: () => void
}

export function LocationAutocomplete({
  label,
  icon: Icon,
  value,
  error,
  inputRef,
  onChange,
  onBlur,
}: LocationAutocompleteProps) {
  const [draft, setDraft] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const anchorRef = useRef<HTMLDivElement>(null)
  const inputId = useId()
  const listId = useId()
  const messageId = useId()

  const text = value ? formatAddress(value.formatted_address) : draft
  const search = useLocationSearch(draft, isOpen && !value)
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
      <Label htmlFor={inputId}>{label}</Label>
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
              placeholder="City, state or address"
              className="truncate pr-11 pl-9"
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
              onBlur={onBlur}
            />
            {text && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Clear ${label.toLowerCase()}`}
                className="absolute top-0 right-0"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => changeText('')}
              >
                <X />
              </Button>
            )}
          </div>
        </PopoverAnchor>
        <PopoverContent
          align="start"
          aria-label={`${label} search`}
          className="w-(--radix-popover-trigger-width) p-2"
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
          />
        </PopoverContent>
      </Popover>
      <FieldMessage id={messageId} error={error} />
    </div>
  )
}
