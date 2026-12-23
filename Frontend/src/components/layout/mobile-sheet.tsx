import { useEffect, useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { useSheetDrag } from './use-sheet-drag'

type SnapPoint = 'compact' | 'half' | 'expanded'

const COMPACT_HEIGHT_PX = 64
interface MobileSheetProps {
  title: string
  actions?: ReactNode
  isHidden: boolean
  children: ReactNode
}

export function MobileSheet({ title, actions, isHidden, children }: MobileSheetProps) {
  const isEditing = useWorkspaceStore((state) => state.isEditingTrip)
  const [snapPoint, setSnapPoint] = useState<SnapPoint>(isEditing ? 'expanded' : 'half')
  const { sheetRef, height, handleProps } = useSheetDrag<SnapPoint>({
    // The form has just two stops. Results also allow a split view with the map.
    getHeights: (available, startHeight) =>
      isEditing
        ? {
            compact: COMPACT_HEIGHT_PX,
            expanded: snapPoint === 'compact' ? Math.min(available, 460) : startHeight,
          }
        : { compact: COMPACT_HEIGHT_PX, half: available * 0.42, expanded: available * 0.88 },
    onSnap: setSnapPoint,
  })
  const titleId = useId()
  const isCompact = snapPoint === 'compact'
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
        const choosing = Boolean(state.pickingEnd || state.point)
        if (choosing !== Boolean(previous.pickingEnd || previous.point)) {
          setSnapPoint(
            choosing ? 'compact' : useWorkspaceStore.getState().isEditingTrip ? 'expanded' : 'half',
          )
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
        'flex shrink-0 flex-col rounded-t-3xl border-t bg-background pb-[env(safe-area-inset-bottom)]',
        !isDragging && [
          'transition-[height] duration-200',
          isCompact && 'h-[calc(4rem+env(safe-area-inset-bottom))]',
          snapPoint === 'half' && 'h-[42%]',
          snapPoint === 'expanded' &&
            (isEditing
              ? 'max-h-[calc(100%-7.5rem)] short:max-h-full [@media(max-height:640px)]:max-h-[calc(100%-5rem)]'
              : 'h-[88%]'),
        ],
      )}
    >
      <div
        {...handleProps}
        className="relative flex h-16 shrink-0 cursor-grab touch-none items-center gap-1 pt-2 pr-2 pl-4 active:cursor-grabbing"
      >
        <span
          aria-hidden="true"
          className="absolute top-2 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-border"
        />
        <h2 id={titleId} className="mr-auto text-xl select-none">
          {title}
        </h2>
        {actions}
        {isEditing ? (
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={!isCompact}
            aria-label={isCompact ? 'Expand trip panel' : 'Collapse trip panel'}
            onClick={() => setSnapPoint(isCompact ? 'expanded' : 'compact')}
          >
            {isCompact ? <ChevronUp /> : <ChevronDown />}
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Collapse trip panel"
              aria-disabled={isCompact}
              onClick={() => setSnapPoint(snapPoint === 'expanded' ? 'half' : 'compact')}
            >
              <ChevronDown />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Expand trip panel"
              aria-disabled={snapPoint === 'expanded'}
              onClick={() => setSnapPoint(isCompact ? 'half' : 'expanded')}
            >
              <ChevronUp />
            </Button>
          </>
        )}
      </div>
      <div
        key={isEditing ? 'editor' : 'results'}
        hidden={isCompact && !isDragging}
        className={cn(
          'flex min-h-0 flex-col gap-6 overflow-y-auto overscroll-contain',
          isEditing ? 'px-4 pt-1 pb-3 [@media(max-height:600px)]:pt-0' : 'flex-1 px-5 pt-2 pb-5',
        )}
      >
        {children}
      </div>
    </section>
  )
}
