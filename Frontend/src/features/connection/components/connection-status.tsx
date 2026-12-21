import { CircleCheck, LoaderCircle, Unplug, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useServiceHealth } from '../hooks/use-service-health'
import { ConnectionDetails } from './connection-details'

interface StatusDisplay {
  label: string
  icon: LucideIcon
  iconClassName: string
}

const STATUS_DISPLAYS: Record<'pending' | 'success' | 'error', StatusDisplay> = {
  pending: { label: 'Checking', icon: LoaderCircle, iconClassName: 'animate-spin' },
  success: { label: 'Connected', icon: CircleCheck, iconClassName: 'text-foreground' },
  error: { label: 'Unavailable', icon: Unplug, iconClassName: 'text-destructive' },
}

export function ConnectionStatus() {
  const health = useServiceHealth()
  const { label, icon: Icon, iconClassName } = STATUS_DISPLAYS[health.status]

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="px-3">
          <Icon aria-hidden="true" className={iconClassName} />
          <span className="sr-only">Planning service:</span>{' '}
          <span aria-live="polite" className="max-sm:sr-only">
            {label}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Planning service status">
        <ConnectionDetails health={health} />
      </PopoverContent>
    </Popover>
  )
}
