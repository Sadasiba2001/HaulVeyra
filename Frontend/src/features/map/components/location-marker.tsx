import { useEffect, useEffectEvent, useState } from 'react'
import { createPortal } from 'react-dom'
import { Marker, type Map as MapInstance } from 'maplibre-gl'
import { cn } from '@/lib/utils'
import type { Coordinates } from '@/types/api'
import type { TripEnd } from '@/types/location'
import { toCoordinates } from '../utils/coordinates'

interface LocationMarkerProps {
  map: MapInstance
  kind: TripEnd | 'point'
  label: string
  coordinates: Coordinates
  onMove?: (coordinates: Coordinates) => void
}

function MarkerPin({ kind }: { kind: LocationMarkerProps['kind'] }) {
  return (
    <span className="flex size-11 touch-none items-end justify-center">
      <svg
        viewBox="0 0 28 36"
        aria-hidden="true"
        className={cn(
          'h-9 w-7 stroke-background',
          kind === 'point' ? 'fill-primary' : 'fill-foreground',
        )}
      >
        <path
          strokeWidth="2"
          d="M14 35C14 35 26 22.5 26 13.5A12 12 0 1 0 2 13.5C2 22.5 14 35 14 35Z"
        />
        <g stroke="none" className="fill-background">
          {kind === 'destination' ? (
            <rect x="9.5" y="9" width="9" height="9" />
          ) : (
            <circle cx="14" cy="13.5" r="5" />
          )}
        </g>
      </svg>
    </span>
  )
}

export function LocationMarker({ map, kind, label, coordinates, onMove }: LocationMarkerProps) {
  const [element] = useState(() => document.createElement('div'))
  const { latitude, longitude } = coordinates
  const isDraggable = onMove !== undefined
  const handleMove = useEffectEvent((moved: Coordinates) => onMove?.(moved))

  useEffect(() => {
    element.setAttribute('role', 'img')
    element.setAttribute('aria-label', label)
    element.setAttribute('title', label)
  }, [element, label])

  useEffect(() => {
    const marker = new Marker({ element, anchor: 'bottom', draggable: isDraggable })
      .setLngLat([longitude, latitude])
      .addTo(map)
    marker.on('dragend', () => handleMove(toCoordinates(marker.getLngLat())))
    return () => {
      marker.remove()
    }
  }, [map, element, latitude, longitude, isDraggable])

  return createPortal(<MarkerPin kind={kind} />, element)
}
