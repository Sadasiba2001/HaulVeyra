import { useEffect, useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { isChoosingForPanel, useLocationPickerStore } from '@/stores/location-picker-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { useSheetDrag } from './use-sheet-drag'

type SnapPoint = 'compact' | 'half' | 'expanded'

const SNAP_POINTS: Record<
  SnapPoint,
  { heightClassName: string; smaller: SnapPoint; larger: SnapPoint }
> = {
  compact: {
    heightClassName: 'h-[calc(4rem+env(safe-area-inset-bottom))]',
    smaller: 'compact',
    larger: 'half',
  },
  half: { heightClassName: 'h-[42%]', smaller: 'compact', larger: 'expanded' },
  expanded: { heightClassName: 'h-[88%]', smaller: 'half', larger: 'expanded' },
}

const COMPACT_HEIGHT_PX = 64

const getSnapHeights = (availableHeight: number): Record<SnapPoint, number> => ({
  compact: COMPACT_HEIGHT_PX,
  half: availableHeight * 0.42,
  expanded: availableHeight * 0.88,
})

interface MobileSheetProps {
  title: string
  actions?: ReactNode
  isHidden: boolean
  children: ReactNode
}

export function MobileSheet({ title, actions, isHidden, children }: MobileSheetProps) {
  const [snapPoint, setSnapPoint] = useState<SnapPoint>('half')
  const { sheetRef, height, handleProps } = useSheetDrag({
    getHeights: getSnapHeights,
    onSnap: setSnapPoint,
  })
  const titleId = useId()
  const { heightClassName, smaller, larger } = SNAP_POINTS[snapPoint]
  const isDragging = height !== null

  useEffect(
    () =>
      useWorkspaceStore.subscribe(({ isEditingTrip }, previous) => {
        if (isEditingTrip !== previous.isEditingTrip) {
          setSnapPoint(isEditingTrip ? 'expanded' : 'half')
        }
      }),
    [],
  )

  useEffect(
    () =>
      useLocationPickerStore.subscribe((state, previous) => {
        const isChoosing = isChoosingForPanel(state)
        if (isChoosing !== isChoosingForPanel(previous)) {
          setSnapPoint(isChoosing ? 'compact' : 'expanded')
        }
      }),
    [],
  )

  return (
    <section
      ref={sheetRef}
      aria-labelledby={titleId}
      data-snap-point={snapPoint}
      hidden={isHidden}
      style={isDragging ? { height } : undefined}
      className={cn(
        'flex shrink-0 flex-col rounded-t-xl border-t bg-background pb-[env(safe-area-inset-bottom)]',
        !isDragging && ['transition-[height] duration-200', heightClassName],
      )}
    >
      <div
        {...handleProps}
        className="relative flex h-16 shrink-0 cursor-grab touch-none items-center gap-1 pt-2 pr-2 pl-5 active:cursor-grabbing"
      >
        <span
          aria-hidden="true"
          className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-input"
        />
        <h2 id={titleId} className="mr-auto text-xl select-none">
          {title}
        </h2>
        {actions}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Collapse trip panel"
          aria-disabled={smaller === snapPoint}
          onClick={() => setSnapPoint(smaller)}
        >
          <ChevronDown />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Expand trip panel"
          aria-disabled={larger === snapPoint}
          onClick={() => setSnapPoint(larger)}
        >
          <ChevronUp />
        </Button>
      </div>
      {(snapPoint !== 'compact' || isDragging) && (
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-5 pt-2 pb-5">
          {children}
        </div>
      )}
    </section>
  )
}
