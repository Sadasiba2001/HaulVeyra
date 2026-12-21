import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

interface FieldInfoProps {
  label: string
  children: ReactNode
}

export function FieldInfo({ label, children }: FieldInfoProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={label}
          className="relative -my-1 size-6 rounded-full text-muted-foreground after:absolute after:-inset-2.5 hover:text-foreground"
        >
          <Info />
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-64 p-3 text-[0.8125rem]">
        {children}
      </PopoverContent>
    </Popover>
  )
}
