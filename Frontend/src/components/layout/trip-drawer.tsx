import { useEffect, useState, type ReactNode } from 'react'
import { PanelLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { isChoosingForPanel, useLocationPickerStore } from '@/stores/location-picker-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

interface TripDrawerProps {
  title: string
  actions?: ReactNode
  children: ReactNode
}

export function TripDrawer({ title, actions, children }: TripDrawerProps) {
  const [isOpen, setIsOpen] = useState(false)

  useEffect(
    () =>
      useWorkspaceStore.subscribe(({ selectedCheckpointId }, previous) => {
        if (selectedCheckpointId && selectedCheckpointId !== previous.selectedCheckpointId) {
          setIsOpen(false)
        }
      }),
    [],
  )

  useEffect(
    () =>
      useLocationPickerStore.subscribe((state, previous) => {
        const isChoosing = isChoosingForPanel(state)
        if (isChoosing !== isChoosingForPanel(previous)) setIsOpen(!isChoosing)
      }),
    [],
  )

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open trip panel">
              <PanelLeft />
            </Button>
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent>Open trip panel</TooltipContent>
      </Tooltip>
      <SheetContent side="left" className="bg-background" aria-describedby={undefined}>
        <SheetHeader className="min-h-18 flex-row items-center justify-between gap-3 p-5 pr-16 pb-0">
          <SheetTitle>{title}</SheetTitle>
          {actions}
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5 pt-2">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
