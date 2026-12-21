import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setViewportWidth } from '@/test/viewport'
import { WorkspaceLayout } from '../workspace-layout'

function renderLayout(width: number) {
  setViewportWidth(width)
  render(
    <TooltipProvider>
      <WorkspaceLayout panelTitle="Your trip" panel={<p>Panel content</p>} status="Connected">
        Map
      </WorkspaceLayout>
    </TooltipProvider>,
  )
}

describe('WorkspaceLayout', () => {
  it('shows the sidebar on desktop', () => {
    renderLayout(1366)
    expect(screen.getByRole('complementary', { name: 'Your trip' })).toHaveTextContent(
      'Panel content',
    )
  })

  it('opens and closes the tablet drawer from the keyboard and restores focus', async () => {
    renderLayout(768)
    expect(screen.queryByText('Panel content')).not.toBeInTheDocument()

    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'Your trip' })).toHaveTextContent('Panel content')

    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open trip panel' })).toHaveFocus()
  })

  it('moves the mobile sheet between its three sizes from the keyboard', async () => {
    renderLayout(390)
    const sheet = screen.getByRole('region', { name: 'Your trip' })
    expect(sheet).toHaveAttribute('data-snap-point', 'half')

    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(sheet).toHaveAttribute('data-snap-point', 'compact')
    expect(screen.queryByText('Panel content')).not.toBeInTheDocument()

    await userEvent.tab()
    await userEvent.keyboard('{Enter}{Enter}{Enter}')
    expect(sheet).toHaveAttribute('data-snap-point', 'expanded')
    expect(screen.getByRole('button', { name: 'Expand trip panel' })).toHaveFocus()
  })
})
