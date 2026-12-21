import { ErrorNotice } from '@/components/common/error-notice'
import { ApiError } from '@/lib/api/api-error'
import { describePlanningError } from '../utils/planning-error'

export function PlanningFeedback({ error }: { error: Error }) {
  if (error instanceof ApiError && error.kind === 'canceled') {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Analysis canceled. Your trip details are kept.
      </p>
    )
  }

  return <ErrorNotice {...describePlanningError(error)} />
}
