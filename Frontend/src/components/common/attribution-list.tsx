import { cn } from '@/lib/utils'
import type { Attribution } from '@/types/api'

interface AttributionListProps {
  attributions: Attribution[]
  label?: string
  className?: string
}

export function AttributionList({
  attributions,
  label = 'Data credits',
  className,
}: AttributionListProps) {
  return (
    <ul
      aria-label={label}
      className={cn('flex flex-wrap gap-x-3 text-xs text-muted-foreground', className)}
    >
      {attributions.map(({ text, url }) => (
        <li key={`${text}${url}`}>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-6 items-center underline underline-offset-2 hover:text-foreground"
          >
            {text}
          </a>
        </li>
      ))}
    </ul>
  )
}
