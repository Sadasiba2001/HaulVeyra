import { Skeleton } from '@/components/ui/skeleton'

interface LoadingStateProps {
  label: string
  rows?: number
}

export function LoadingState({ label, rows = 2 }: LoadingStateProps) {
  return (
    <div role="status" className="grid gap-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, row) => (
        <Skeleton key={row} className="h-5 w-full last:w-2/3" />
      ))}
    </div>
  )
}
