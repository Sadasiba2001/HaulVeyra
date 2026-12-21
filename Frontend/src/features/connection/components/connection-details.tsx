import { ErrorNotice } from '@/components/common/error-notice'
import { LoadingState } from '@/components/common/loading-state'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api/api-error'
import type { useServiceHealth } from '../hooks/use-service-health'

const timeFormatter = new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' })

interface ConnectionDetailsProps {
  health: ReturnType<typeof useServiceHealth>
}

export function ConnectionDetails({ health }: ConnectionDetailsProps) {
  const checkAgain = () => void health.refetch()

  if (health.isPending) return <LoadingState label="Checking the planning service" />

  if (health.isError) {
    return (
      <ErrorNotice
        title="Planning service unavailable"
        message={health.error.message}
        requestId={health.error instanceof ApiError ? health.error.requestId : null}
        onRetry={checkAgain}
        isRetrying={health.isFetching}
      />
    )
  }

  return (
    <>
      <p className="font-bold">{health.data.service} planning service</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-muted-foreground">
        <dt>Status</dt>
        <dd className="text-right font-mono text-foreground">{health.data.status}</dd>
        <dt>Last checked</dt>
        <dd className="text-right font-mono text-foreground">
          {timeFormatter.format(health.dataUpdatedAt)}
        </dd>
      </dl>
      <Button variant="outline" onClick={checkAgain} disabled={health.isFetching}>
        {health.isFetching ? 'Checking' : 'Check again'}
      </Button>
    </>
  )
}
