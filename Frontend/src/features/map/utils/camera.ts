import type { LngLatBoundsLike, Map as MapInstance } from 'maplibre-gl'
import type { CameraTarget } from '@/stores/map-store'

const LARGEST_PADDING = { top: 136, bottom: 140, left: 64, right: 88 }
const LARGEST_PADDING_SHARES = { top: 0.4, bottom: 0.28, left: 0.12, right: 0.18 }
const MOVE_DURATION_MS = 220
const EDGE_PX = 40
const SIDE_PANEL_PX = 410
const TOP_CONTROLS_PX = 90
const LEGEND_PX = 130
const FIT_EVENT = { isRouteFit: true }
const MANUAL_EVENT = { isManualMove: true }

type CameraEvent = Partial<typeof FIT_EVENT & typeof MANUAL_EVENT & { originalEvent: unknown }>

export function fitBounds(
  map: MapInstance,
  bounds: LngLatBoundsLike,
  duration = MOVE_DURATION_MS,
  event: CameraEvent = FIT_EVENT,
) {
  const { clientWidth, clientHeight } = map.getContainer()
  const limit = (side: keyof typeof LARGEST_PADDING, size: number) =>
    Math.min(LARGEST_PADDING[side], size * LARGEST_PADDING_SHARES[side])

  map.fitBounds(
    bounds,
    {
      padding: {
        top: limit('top', clientHeight),
        bottom: limit('bottom', clientHeight),
        left: limit('left', clientWidth),
        right: limit('right', clientWidth),
      },
      duration,
    },
    event,
  )
}

export function moveToTarget(map: MapInstance, target: CameraTarget) {
  if ('bounds' in target) {
    fitBounds(map, target.bounds, MOVE_DURATION_MS, MANUAL_EVENT)
    return
  }
  const { center, zoom } = target
  map.easeTo(
    { center: [center.longitude, center.latitude], zoom, duration: MOVE_DURATION_MS },
    MANUAL_EVENT,
  )
}

export function zoomBy(map: MapInstance, levels: number) {
  map.zoomTo(map.getZoom() + levels, { duration: MOVE_DURATION_MS }, MANUAL_EVENT)
}

export function revealPosition(
  map: MapInstance,
  center: [longitude: number, latitude: number],
  hasSidePanel: boolean,
) {
  const { clientWidth, clientHeight } = map.getContainer()
  const left = EDGE_PX
  const right = clientWidth - (hasSidePanel ? SIDE_PANEL_PX : EDGE_PX)
  const top = Math.min(TOP_CONTROLS_PX, clientHeight * 0.3)
  const bottom = clientHeight - Math.min(LEGEND_PX, clientHeight * 0.3)
  const { x, y } = map.project(center)
  if (x > left && x < right && y > top && y < bottom) return

  const offset: [number, number] = [
    (left + right - clientWidth) / 2,
    (top + bottom - clientHeight) / 2,
  ]
  map.easeTo({ center, offset, duration: MOVE_DURATION_MS }, MANUAL_EVENT)
}

export function keepFitted(map: MapInstance, bounds: LngLatBoundsLike): () => void {
  let isFitted = true

  const handleMoveStart = ({ isRouteFit, isManualMove, originalEvent }: CameraEvent) => {
    if (isRouteFit) isFitted = true
    else if (isManualMove || originalEvent) isFitted = false
  }
  const handleResize = () => {
    if (isFitted) fitBounds(map, bounds, 0)
  }

  map.on('movestart', handleMoveStart)
  map.on('resize', handleResize)
  return () => {
    map.off('movestart', handleMoveStart)
    map.off('resize', handleResize)
  }
}
