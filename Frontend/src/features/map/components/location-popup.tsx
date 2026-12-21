import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Popup, type Map as MapInstance } from 'maplibre-gl'
import { TABLET_QUERY } from '@/config/breakpoints'
import { useMediaQuery } from '@/hooks/use-media-query'
import type { Coordinates } from '@/types/api'

interface LocationPopupProps {
  map: MapInstance
  coordinates: Coordinates
  children: ReactNode
}

const MARKER_HEIGHT_PX = 42

function AnchoredPopup({ map, coordinates, children }: LocationPopupProps) {
  const [element] = useState(() => document.createElement('div'))
  const { latitude, longitude } = coordinates

  useEffect(() => {
    const popup = new Popup({
      className: 'location-popup',
      closeButton: false,
      closeOnClick: false,
      focusAfterOpen: false,
      maxWidth: 'none',
      offset: MARKER_HEIGHT_PX,
    })
      .setLngLat([longitude, latitude])
      .setDOMContent(element)
      .addTo(map)
    return () => {
      popup.remove()
    }
  }, [map, element, latitude, longitude])

  return createPortal(<div className="w-76">{children}</div>, element)
}

export function LocationPopup(props: LocationPopupProps) {
  const isTabletOrWider = useMediaQuery(TABLET_QUERY)
  if (isTabletOrWider) return <AnchoredPopup {...props} />

  return createPortal(
    <div className="fixed inset-x-0 bottom-0 z-30 rounded-t-xl border-t bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground shadow-md">
      {props.children}
    </div>,
    document.body,
  )
}
