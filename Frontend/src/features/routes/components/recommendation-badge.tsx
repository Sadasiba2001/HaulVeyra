import { Badge } from '@/components/ui/badge'
import type { RouteStanding } from '../utils/route-display'

const STANDING_LABELS: Record<RouteStanding, string> = {
  recommended: 'Recommended',
  provisional: 'Provisional',
  excluded: 'Excluded',
  incomplete_weather: 'Incomplete weather',
}

export function RecommendationBadge({ standing }: { standing: RouteStanding }) {
  return <Badge>{STANDING_LABELS[standing]}</Badge>
}
