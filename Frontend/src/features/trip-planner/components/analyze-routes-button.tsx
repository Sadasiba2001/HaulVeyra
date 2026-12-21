import { Route } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSecondsUntil } from '@/hooks/use-seconds-until'

export function AnalyzeRoutesButton({ retryAt }: { retryAt: number | null }) {
  const secondsLeft = useSecondsUntil(retryAt)

  return (
    <Button type="submit" disabled={secondsLeft > 0}>
      <Route />
      {secondsLeft > 0 ? `Analyze again in ${secondsLeft} s` : 'Analyze routes'}
    </Button>
  )
}
