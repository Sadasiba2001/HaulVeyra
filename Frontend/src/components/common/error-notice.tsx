import { CircleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ErrorNoticeProps {
  title: string
  message: string
  requestId?: string | null
  onRetry?: () => void
  isRetrying?: boolean
}

export function ErrorNotice({
  title,
  message,
  requestId,
  onRetry,
  isRetrying = false,
}: ErrorNoticeProps) {
  return (
    <div role="alert" className="grid gap-3 text-sm">
      <div className="flex gap-2">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div className="grid min-w-0 gap-1">
          <p className="font-bold">{title}</p>
          <p className="text-muted-foreground">{message}</p>
          {requestId && (
            <p className="font-mono text-xs break-all text-muted-foreground">
              Request ID {requestId}
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} disabled={isRetrying}>
          {isRetrying ? 'Trying again' : 'Try again'}
        </Button>
      )}
    </div>
  )
}
