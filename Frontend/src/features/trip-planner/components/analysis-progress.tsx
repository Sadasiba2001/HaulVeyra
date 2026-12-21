import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useRecoverFocus } from '@/hooks/use-recover-focus'

const LONG_REQUEST_MS = 10_000

export function AnalysisProgress({ onCancel }: { onCancel: () => void }) {
  const [isTakingLong, setIsTakingLong] = useState(false)
  const cancelRef = useRecoverFocus<HTMLButtonElement>()

  useEffect(() => {
    const timer = setTimeout(() => setIsTakingLong(true), LONG_REQUEST_MS)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="grid gap-3 rounded-xl border bg-card p-3.5 text-sm">
      <div role="status" className="flex gap-2">
        <LoaderCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin" />
        <div className="grid gap-1">
          <p className="font-bold">Analyzing routes</p>
          <p className="text-muted-foreground">
            {isTakingLong
              ? 'Still working. A long trip can take up to a minute.'
              : 'Checking truck routes and the weather along them.'}
          </p>
        </div>
      </div>
      <Button ref={cancelRef} type="button" variant="outline" onClick={onCancel}>
        Cancel analysis
      </Button>
    </div>
  )
}
