import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { IconButton } from '@/components/common/icon-button'
import { Button } from '@/components/ui/button'
import {
  describeLookupError,
  isOutsideSupportedArea,
} from '@/features/trip-planner/utils/lookup-error'
import { describeSuggestion } from '@/features/trip-planner/utils/suggestion-display'
import { useUnits } from '@/hooks/use-units'
import { formatCoordinates } from '@/lib/format'
import type { MapPoint } from '@/stores/location-picker-store'
import type { TripEnd } from '@/types/location'
import type { MapLocationPicker } from '../hooks/use-map-location-picker'

interface LocationSelectionCardProps {
  picker: MapLocationPicker
  point: MapPoint
}

const TITLES: Record<MapPoint['source'], string> = {
  map: 'Selected point',
  marker: 'Moved marker',
  device: 'Your location',
}

export function LocationSelectionCard({ picker, point }: LocationSelectionCardProps) {
  const { found, error, moveProblem, addressDistanceMeters, isAnalyzing } = picker
  const units = useUnits()
  const cardRef = useRef<HTMLElement>(null)
  const isMarkerMove = point.source === 'marker'
  const problem = moveProblem ?? (error && describeLookupError(error))
  const canRetry = error !== null && !isOutsideSupportedArea(error)
  const choices: TripEnd[] = point.end ? [point.end] : ['origin', 'destination']
  const title = TITLES[point.source]
  const place = found && describeSuggestion(found)

  useEffect(() => cardRef.current?.focus({ preventScroll: true }), [])

  return (
    <section
      ref={cardRef}
      tabIndex={-1}
      aria-label={title}
      className="grid gap-3 p-4 pt-1.5 text-sm outline-none"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        picker.close()
      }}
    >
      <div className="-mr-2.5 flex items-center justify-between gap-2">
        <h3 className="text-base">{title}</h3>
        <IconButton
          label={isMarkerMove ? 'Put the marker back' : 'Close selected point'}
          icon={X}
          onClick={picker.close}
        />
      </div>
      <div role="status" className="grid gap-1">
        {problem && <p className="text-destructive">{problem}</p>}
        {!problem && !place && <p className="text-muted-foreground">Finding the address…</p>}
        {!problem && place && (
          <>
            <p className="font-bold wrap-anywhere">{place.title}</p>
            {place.detail && <p className="wrap-anywhere text-muted-foreground">{place.detail}</p>}
            {addressDistanceMeters === null ? (
              <p className="text-muted-foreground">
                No address found here. This exact point will be used.
              </p>
            ) : (
              found?.name === null && (
                <p className="text-muted-foreground">
                  The nearest address is {units.formatMeters(addressDistanceMeters)} away. This
                  exact point will be used.
                </p>
              )
            )}
          </>
        )}
      </div>
      <p className="text-[0.8125rem] text-muted-foreground">
        Latitude, longitude: <span className="font-mono">{formatCoordinates(point)}</span>
        {point.accuracyMeters !== null && (
          <> / accurate to about {units.formatMeters(point.accuracyMeters)}</>
        )}
      </p>
      <div className="flex flex-wrap gap-2 empty:hidden">
        {canRetry && (
          <Button variant="outline" onClick={picker.retry}>
            Try again
          </Button>
        )}
        {isMarkerMove && problem && (
          <Button variant="outline" onClick={picker.close}>
            Put the marker back
          </Button>
        )}
        {!isMarkerMove &&
          !problem &&
          choices.map((end) => (
            <Button
              key={end}
              variant={point.end ? 'default' : 'outline'}
              className="flex-1"
              disabled={!found || isAnalyzing}
              onClick={() => picker.choose(end)}
            >
              Set as {end}
            </Button>
          ))}
      </div>
    </section>
  )
}
