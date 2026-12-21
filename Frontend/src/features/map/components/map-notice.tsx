import type { ReactNode } from 'react'

export function MapNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="pointer-events-auto flex w-fit max-w-full flex-wrap items-center gap-x-3 rounded-lg border bg-background px-3 py-1.5 text-sm"
    >
      {children}
    </div>
  )
}
