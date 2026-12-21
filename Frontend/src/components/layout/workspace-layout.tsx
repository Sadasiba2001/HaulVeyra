import type { ReactNode } from 'react'
import { DESKTOP_QUERY, TABLET_QUERY } from '@/config/breakpoints'
import { useMediaQuery } from '@/hooks/use-media-query'
import { AppHeader } from './app-header'
import { MobileSheet } from './mobile-sheet'
import { TripDrawer } from './trip-drawer'
import { TripSidebar } from './trip-sidebar'

interface WorkspaceLayoutProps {
  panelTitle: string
  panel: ReactNode
  panelActions?: ReactNode
  status: ReactNode
  isPanelHidden: boolean
  children: ReactNode
}

export function WorkspaceLayout({
  panelTitle,
  panel,
  panelActions,
  status,
  isPanelHidden,
  children,
}: WorkspaceLayoutProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const isTabletOrWider = useMediaQuery(TABLET_QUERY)
  const isTablet = isTabletOrWider && !isDesktop

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader
        navigation={
          isTablet && (
            <TripDrawer title={panelTitle} actions={panelActions}>
              {panel}
            </TripDrawer>
          )
        }
        status={status}
      />
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {isDesktop && (
          <TripSidebar title={panelTitle} actions={panelActions} isHidden={isPanelHidden}>
            {panel}
          </TripSidebar>
        )}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</main>
        {!isTabletOrWider && (
          <MobileSheet title={panelTitle} actions={panelActions} isHidden={isPanelHidden}>
            {panel}
          </MobileSheet>
        )}
      </div>
    </div>
  )
}
