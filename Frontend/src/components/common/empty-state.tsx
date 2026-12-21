import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
}

export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex max-w-sm flex-col items-center gap-2 text-center">
      <Icon aria-hidden="true" className="size-6 text-muted-foreground" />
      <h2 className="text-xl">{title}</h2>
      <p className="text-sm text-pretty text-muted-foreground">{description}</p>
    </div>
  )
}
