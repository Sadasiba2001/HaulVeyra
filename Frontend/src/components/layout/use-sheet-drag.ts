import { useRef, useState, type PointerEvent } from 'react'

const DRAG_THRESHOLD_PX = 5
const FLICK_SPEED_PX_PER_MS = 0.5
const FLICK_REACH_MS = 200

interface Drag {
  startY: number
  startHeight: number
  lastY: number
  lastTime: number
  speed: number
}

interface SheetDragOptions<SnapPoint extends string> {
  getHeights: (availableHeight: number, startHeight: number) => Partial<Record<SnapPoint, number>>
  onSnap: (snapPoint: SnapPoint) => void
}

export function useSheetDrag<SnapPoint extends string>({
  getHeights,
  onSnap,
}: SheetDragOptions<SnapPoint>) {
  const sheetRef = useRef<HTMLElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const [height, setHeight] = useState<number | null>(null)

  const readHeights = (startHeight: number) => {
    const heights = getHeights(sheetRef.current?.parentElement?.clientHeight ?? 0, startHeight)
    return Object.entries(heights) as [SnapPoint, number][]
  }

  const handlePointerDown = ({ clientY, timeStamp, isPrimary }: PointerEvent) => {
    if (!isPrimary || !sheetRef.current) return
    dragRef.current = {
      startY: clientY,
      startHeight: sheetRef.current.offsetHeight,
      lastY: clientY,
      lastTime: timeStamp,
      speed: 0,
    }
  }

  const handlePointerMove = (event: PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    const distance = drag.startY - event.clientY
    if (height === null && Math.abs(distance) < DRAG_THRESHOLD_PX) return

    if (height === null) event.currentTarget.setPointerCapture(event.pointerId)
    const elapsed = Math.max(1, event.timeStamp - drag.lastTime)
    drag.speed = (drag.lastY - event.clientY) / elapsed
    drag.lastY = event.clientY
    drag.lastTime = event.timeStamp

    const limits = readHeights(drag.startHeight).map(([, limit]) => limit)
    setHeight(
      Math.min(Math.max(...limits), Math.max(Math.min(...limits), drag.startHeight + distance)),
    )
  }

  const handlePointerEnd = () => {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag || height === null) return

    const isFlick = Math.abs(drag.speed) > FLICK_SPEED_PX_PER_MS
    const target = height + (isFlick ? drag.speed * FLICK_REACH_MS : 0)
    const [nearest] = readHeights(drag.startHeight).sort(
      ([, first], [, second]) => Math.abs(first - target) - Math.abs(second - target),
    )
    setHeight(null)
    if (nearest) onSnap(nearest[0])
  }

  return {
    sheetRef,
    height,
    handleProps: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerEnd,
      onPointerCancel: handlePointerEnd,
    },
  }
}
