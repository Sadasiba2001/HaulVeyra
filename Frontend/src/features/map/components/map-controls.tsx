import type { LngLatBoundsLike, Map as MapInstance } from 'maplibre-gl'
import { Expand, LocateFixed, Minus, Plus, Route, Shrink } from 'lucide-react'
import { IconButton } from '@/components/common/icon-button'
import { useCurrentLocation } from '@/features/trip-planner/hooks/use-current-location'
import { useExpandedMap } from '../hooks/use-expanded-map'
import { fitBounds, zoomBy } from '../utils/camera'
import { MapNotice } from './map-notice'
import { MapOptions } from './map-options'

interface MapControlsProps {
  map: MapInstance
  tripBounds: LngLatBoundsLike | null
}

const GROUP_CLASS_NAME = 'flex flex-col overflow-hidden rounded-lg border bg-background'

export function MapControls({ map, tripBounds }: MapControlsProps) {
  const { isExpanded, toggleExpanded } = useExpandedMap()
  const { locate, isLocating, problem } = useCurrentLocation(null)

  return (
    <div className="pointer-events-auto relative flex shrink-0 flex-col gap-2 [@container(max-height:19rem)]:flex-row-reverse [@container(max-height:19rem)]:items-start">
      <div
        className={`${GROUP_CLASS_NAME} ${isExpanded ? '' : 'max-md:hidden'} [@container(max-height:19rem)]:hidden`}
      >
        <IconButton label="Zoom in" icon={Plus} tooltipSide="left" onClick={() => zoomBy(map, 1)} />
        <IconButton
          label="Zoom out"
          icon={Minus}
          tooltipSide="left"
          onClick={() => zoomBy(map, -1)}
        />
      </div>
      <div className={`${GROUP_CLASS_NAME} [@container(max-height:14rem)]:flex-row`}>
        {tripBounds && (
          <>
            <IconButton
              label="Fit routes"
              icon={Route}
              tooltipSide="left"
              onClick={() => fitBounds(map, tripBounds)}
            />
            <MapOptions />
          </>
        )}
        <IconButton
          label="Show my location"
          icon={LocateFixed}
          tooltipSide="left"
          aria-busy={isLocating}
          className={isLocating ? 'animate-pulse' : undefined}
          onClick={locate}
        />
        <IconButton
          label={isExpanded ? 'Leave full screen' : 'Full screen map'}
          icon={isExpanded ? Shrink : Expand}
          tooltipSide="left"
          onClick={toggleExpanded}
        />
      </div>
      {problem && (
        <div className="absolute top-0 right-full mr-2 w-max max-w-60">
          <MapNotice>{problem}</MapNotice>
        </div>
      )}
    </div>
  )
}
