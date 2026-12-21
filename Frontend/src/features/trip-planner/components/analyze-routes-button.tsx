import { Route } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSecondsUntil } from '@/hooks/use-seconds-until'

interface AnalyzeRoutesButtonProps {
  retryAt: number | null
  className?: string
}

export function AnalyzeRoutesButton({ retryAt, className }: AnalyzeRoutesButtonProps) {
  const secondsLeft = useSecondsUntil(retryAt)

  return (
    <Button type="submit" className={className} disabled={secondsLeft > 0}>
      <Route />
      {secondsLeft > 0 ? `Analyze again in ${secondsLeft} s` : 'Analyze routes'}
    </Button>
  )
}
