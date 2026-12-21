import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { IconButton } from '@/components/common/icon-button'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { TABLET_QUERY } from '@/config/breakpoints'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { useSelectedCheckpoint } from '../hooks/use-selected-checkpoint'
import { useTripAnalysis } from '../hooks/use-trip-analysis'
import { formatRouteNumber } from '../utils/route-display'
import { CheckpointDetails } from './checkpoint-details'

interface DockedPanelProps {
  title: string
  onClose: () => void
  children: ReactNode
}

function DockedPanel({ title, onClose, children }: DockedPanelProps) {
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const opener = document.activeElement
    if (!(opener instanceof HTMLElement) || !opener.matches(':focus-visible')) return
    panelRef.current?.focus()
    return () => opener.focus()
  }, [])

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose()
      }}
      className="absolute top-18 right-18 z-10 flex max-h-[calc(100%-12rem)] w-78 flex-col rounded-xl border bg-background shadow-md @4xl:top-3 @4xl:max-h-[calc(100%-9rem)]"
    >
      <div className="flex items-center justify-between gap-2 py-1 pr-1 pl-4">
        <h3 className="text-base">{title}</h3>
        <IconButton label="Close checkpoint details" icon={X} onClick={onClose} />
      </div>
      <div className="overflow-y-auto px-4 pb-2">{children}</div>
    </aside>
  )
}

export function CheckpointPanel() {
  const analysis = useTripAnalysis()
  const selection = useSelectedCheckpoint()
  const clearCheckpoint = useWorkspaceStore((state) => state.clearCheckpoint)
  const isTabletOrWider = useMediaQuery(TABLET_QUERY)
  if (!analysis || !selection) return null

  const { route, checkpoint } = selection
  const title = `Checkpoint ${checkpoint.sequence}, route ${formatRouteNumber(route.id)}`
  const details = <CheckpointDetails analysis={analysis} {...selection} />

  if (isTabletOrWider) {
    return (
      <DockedPanel title={title} onClose={clearCheckpoint}>
        {details}
      </DockedPanel>
    )
  }

  return (
    <Sheet
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) clearCheckpoint()
      }}
    >
      <SheetContent
        side="bottom"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
        }}
        className="max-h-[70dvh] gap-2 rounded-t-xl bg-background"
      >
        <SheetHeader className="pb-0">
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="overflow-y-auto p-4 pt-0">{details}</div>
      </SheetContent>
    </Sheet>
  )
}
