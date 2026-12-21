import type { Attribution } from '@/types/api'

export function AttributionList({ attributions }: { attributions: Attribution[] }) {
  return (
    <ul aria-label="Data credits" className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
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
