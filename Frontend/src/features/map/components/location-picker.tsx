import { useEffect } from 'react'
import type { Map as MapInstance } from 'maplibre-gl'
import { Button } from '@/components/ui/button'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { useMapLocationPicker } from '../hooks/use-map-location-picker'
import { toCoordinates } from '../utils/coordinates'
import { LocationMarker } from './location-marker'
import { LocationPopup } from './location-popup'
import { LocationSelectionCard } from './location-selection-card'
import { MapNotice } from './map-notice'

const END_LABELS = { origin: 'Origin', destination: 'Destination' }

export function LocationPicker({ map }: { map: MapInstance }) {
  const picker = useMapLocationPicker()
  const choosePoint = useLocationPickerStore((state) => state.choosePoint)
  const { pickingEnd, point, ends, close } = picker

  useEffect(() => {
    if (!pickingEnd) return
    const canvas = map.getCanvas()
    canvas.style.cursor = 'crosshair'
    const handleKeyDown = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') close()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      canvas.style.cursor = ''
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [map, pickingEnd, close])

  return (
    <>
      {(['origin', 'destination'] as const).map((end) => {
        const moved = point?.source === 'marker' && point.end === end ? point : null
        const coordinates = moved ?? ends[end]
        return (
          coordinates && (
            <LocationMarker
              key={end}
              map={map}
              kind={end}
              label={`${END_LABELS[end]}: ${ends[end]?.formatted_address ?? 'moved marker'}`}
              coordinates={coordinates}
              onMove={
                picker.canMove(end) ? (position) => picker.moveMarker(end, position) : undefined
              }
            />
          )
        )
      })}
      {point && point.source !== 'marker' && (
        <LocationMarker map={map} kind="point" label="Selected point" coordinates={point} />
      )}
      {point && (
        <LocationPopup map={map} coordinates={point}>
          <LocationSelectionCard
            key={`${point.source} ${point.latitude} ${point.longitude}`}
            picker={picker}
            point={point}
          />
        </LocationPopup>
      )}
      {pickingEnd && (
        <div className="order-first max-w-[calc(100%-3.5rem)] self-start md:self-center">
          <MapNotice>
            <span>
              Select the <strong>{pickingEnd}</strong> on the map.
            </span>
            <span className="flex">
              <Button variant="ghost" onClick={() => choosePoint(toCoordinates(map.getCenter()))}>
                Use map center
              </Button>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
            </span>
          </MapNotice>
        </div>
      )}
    </>
  )
}
