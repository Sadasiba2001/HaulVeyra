import type { ReactNode } from 'react'
import { BrandMark } from '@/components/common/brand-mark'

interface AppHeaderProps {
  navigation?: ReactNode
  status: ReactNode
}

export function AppHeader({ navigation, status }: AppHeaderProps) {
  return (
    <header className="flex h-13 shrink-0 items-center gap-1 border-b px-4 md:h-15 md:gap-3 lg:px-5 short:h-12">
      {navigation}
      <div className="flex items-center gap-2.5">
        <BrandMark className="h-4.5 text-primary md:h-5" />
        <h1 className="text-lg md:text-xl">HaulVeyra</h1>
      </div>
      <p className="ml-6 hidden font-mono text-xs text-muted-foreground uppercase md:block">
        Trip planner
      </p>
      <div className="ml-auto flex min-w-0 items-center gap-0.5 md:gap-3">{status}</div>
    </header>
  )
}
