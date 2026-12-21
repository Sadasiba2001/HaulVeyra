import { cn } from '@/lib/utils'

interface FieldMessageProps {
  id: string
  error?: string
  hint?: string
}

export function FieldMessage({ id, error, hint }: FieldMessageProps) {
  return (
    <p
      id={id}
      aria-live="polite"
      className={cn(
        'text-[0.8125rem] empty:hidden',
        error ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {error ?? hint}
    </p>
  )
}
