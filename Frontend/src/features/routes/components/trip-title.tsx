import { formatAddress } from '@/lib/format'
import { useTripAnalysis } from '../hooks/use-trip-analysis'

export function TripTitle() {
  const analysis = useTripAnalysis()
  if (!analysis) return null

  const [origin, destination] = [analysis.origin, analysis.destination].map((location) =>
    formatAddress(location.formatted_address),
  )
  return (
    <p className="hidden min-w-0 truncate font-mono text-xs lg:block">
      {origin} to {destination}
    </p>
  )
}
