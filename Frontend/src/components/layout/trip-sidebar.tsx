import type { ReactNode } from 'react'

interface TripSidebarProps {
  title: string
  actions?: ReactNode
  isHidden: boolean
  children: ReactNode
}

export function TripSidebar({ title, actions, isHidden, children }: TripSidebarProps) {
  return (
    <aside aria-label={title} hidden={isHidden} className="flex w-90 shrink-0 flex-col border-r">
      <div className="box-content flex min-h-11 shrink-0 items-center justify-between gap-3 border-b px-5 py-3">
        <h2 className="text-2xl leading-tight">{title}</h2>
        {actions}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5 pt-4">{children}</div>
    </aside>
  )
}
