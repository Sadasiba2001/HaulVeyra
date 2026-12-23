import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { setViewportWidth } from '@/test/viewport'
import { WorkspaceLayout } from '../workspace-layout'

function renderLayout(width: number, results = false) {
  useWorkspaceStore.setState(useWorkspaceStore.getInitialState(), true)
  if (results) useWorkspaceStore.getState().showResults('route-1')
  setViewportWidth(width)
  render(
    <TooltipProvider>
      <WorkspaceLayout
        panelTitle="Your trip"
        panel={<p>Panel content</p>}
        isPanelHidden={false}
        status="Connected"
      >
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

  it('opens the full form and uses one keyboard control to toggle it', async () => {
    renderLayout(390)
    const sheet = screen.getByRole('region', { name: 'Your trip' })
    expect(sheet).toHaveAttribute('data-snap-point', 'expanded')
    const toggle = screen.getByRole('button', { name: 'Collapse trip panel' })
    expect(screen.queryByRole('button', { name: 'Expand trip panel' })).toBeNull()
    toggle.focus()
    await userEvent.keyboard('{Enter}')
    expect(sheet).toHaveAttribute('data-snap-point', 'compact')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.keyboard('{Enter}')
    expect(sheet).toHaveAttribute('data-snap-point', 'expanded')
    expect(toggle).toHaveFocus()
  })

  it('moves the mobile sheet between its three sizes from the keyboard', async () => {
    renderLayout(390, true)
    const sheet = screen.getByRole('region', { name: 'Your trip' })
    expect(sheet).toHaveAttribute('data-snap-point', 'half')

    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(sheet).toHaveAttribute('data-snap-point', 'compact')
    expect(screen.getByText('Panel content')).not.toBeVisible()

    await userEvent.tab()
    await userEvent.keyboard('{Enter}{Enter}{Enter}')
    expect(sheet).toHaveAttribute('data-snap-point', 'expanded')
    expect(screen.getByRole('button', { name: 'Expand trip panel' })).toHaveFocus()
  })

  it.each([
    ['up', [600, 300, 120], 'expanded'],
    ['down', [600, 800, 990], 'compact'],
    ['a little', [600, 598, 597], 'half'],
  ])('snaps after dragging the mobile sheet %s', (_, [start, middle, end], snapPoint) => {
    renderLayout(390, true)
    const sheet = screen.getByRole('region', { name: 'Your trip' })
    Object.defineProperty(sheet, 'offsetHeight', { value: 500 })
    Object.defineProperty(sheet.parentElement, 'clientHeight', { value: 1000 })
    const handle = screen.getByRole('heading', { name: 'Your trip' })

    const drag = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientY?: number) =>
      fireEvent[type](handle, { clientY, isPrimary: true, pointerId: 1 })
    drag('pointerDown', start)
    drag('pointerMove', middle)
    drag('pointerMove', end)
    drag('pointerUp', end)
    expect(sheet).toHaveAttribute('data-snap-point', snapPoint)
  })

  it('opens the mobile sheet for editing and shows the map with the results', () => {
    renderLayout(390)
    const sheet = screen.getByRole('region', { name: 'Your trip' })
    act(() => useWorkspaceStore.getState().showResults('route-1'))
    expect(sheet).toHaveAttribute('data-snap-point', 'half')
    act(() => useWorkspaceStore.getState().editTrip())
    expect(sheet).toHaveAttribute('data-snap-point', 'expanded')
  })
})
