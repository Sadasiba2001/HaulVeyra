import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type SnapPoint = 'compact' | 'half' | 'expanded'

const SNAP_POINTS: Record<
  SnapPoint,
  { heightClassName: string; smaller: SnapPoint; larger: SnapPoint }
> = {
  compact: { heightClassName: 'h-15', smaller: 'compact', larger: 'half' },
  half: { heightClassName: 'h-1/2', smaller: 'compact', larger: 'expanded' },
  expanded: { heightClassName: 'h-[88%]', smaller: 'half', larger: 'expanded' },
}

interface MobileSheetProps {
  title: string
  children: ReactNode
}

export function MobileSheet({ title, children }: MobileSheetProps) {
  const [snapPoint, setSnapPoint] = useState<SnapPoint>('half')
  const titleId = useId()
  const { heightClassName, smaller, larger } = SNAP_POINTS[snapPoint]

  return (
    <section
      aria-labelledby={titleId}
      data-snap-point={snapPoint}
      className={cn(
        'flex shrink-0 flex-col rounded-t-xl border-t bg-background transition-[height] duration-200',
        heightClassName,
      )}
    >
      <div className="flex h-15 shrink-0 items-center gap-1 pr-2 pl-4">
        <h2 id={titleId} className="mr-auto text-xl">
          {title}
        </h2>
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
      {snapPoint !== 'compact' && (
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 pt-2">
          {children}
        </div>
      )}
    </section>
  )
}
