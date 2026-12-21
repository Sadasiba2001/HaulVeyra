import type { ReactNode } from 'react'

interface TripSidebarProps {
  title: string
  isHidden: boolean
  children: ReactNode
}

export function TripSidebar({ title, isHidden, children }: TripSidebarProps) {
  return (
    <aside
      aria-label={title}
      hidden={isHidden}
      className="flex w-90 shrink-0 flex-col gap-6 overflow-y-auto border-r p-5"
    >
      <h2 className="text-[1.75rem] leading-tight">{title}</h2>
      {children}
    </aside>
  )
}
