import type { ReactNode } from 'react'
import { PanelLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

interface TripDrawerProps {
  title: string
  children: ReactNode
}

export function TripDrawer({ title, children }: TripDrawerProps) {
  return (
    <Sheet>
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
        <SheetHeader className="p-5 pb-0">
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5 pt-2">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
