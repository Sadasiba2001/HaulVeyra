import { Button } from '@/components/ui/button'
import { useSecondsUntil } from '@/hooks/use-seconds-until'
import { ApiError } from '@/lib/api/api-error'

const EXPIRED_CODES = new Set(['expired_timeline_token', 'invalid_timeline_token'])

interface TimelineProblemProps {
  error: Error
  failedAt: number
  isRetrying: boolean
  onRetry: () => void
}

export function TimelineProblem({ error, failedAt, isRetrying, onRetry }: TimelineProblemProps) {
  const apiError = error instanceof ApiError ? error : null
  const retryAfter = apiError?.retryAfterSeconds ?? null
  const secondsLeft = useSecondsUntil(retryAfter === null ? null : failedAt + retryAfter * 1000)

  if (EXPIRED_CODES.has(apiError?.code ?? '')) {
    return (
      <p role="alert" className="text-sm">
        The forecast for this trip has expired. Edit the trip and analyze the routes again.
      </p>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <p role="alert">
        {apiError?.status === 429
          ? 'Too many forecast requests. Your routes are not affected.'
          : 'The 48-hour forecast could not be loaded. Your routes are not affected.'}
      </p>
      <Button variant="outline" disabled={isRetrying || secondsLeft > 0} onClick={onRetry}>
        {secondsLeft > 0 ? `Try again in ${secondsLeft} s` : 'Try again'}
      </Button>
    </div>
  )
}
