import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'

const root = document.documentElement

async function renderToggle() {
  vi.resetModules()
  const { ThemeToggle } = await import('../theme-toggle')
  render(<ThemeToggle />, { wrapper: TooltipProvider })
}

afterEach(() => {
  localStorage.clear()
  root.classList.remove('light')
  vi.restoreAllMocks()
})

describe('ThemeToggle', () => {
  it('starts dark and remembers the light theme', async () => {
    await renderToggle()
    expect(root).not.toHaveClass('light')

    await userEvent.click(screen.getByRole('button', { name: 'Use light theme' }))
    expect(root).toHaveClass('light')
    expect(localStorage.getItem('haulveyra-theme')).toBe('light')
  })

  it('restores the saved theme', async () => {
    localStorage.setItem('haulveyra-theme', 'light')
    await renderToggle()
    expect(root).toHaveClass('light')
    expect(screen.getByRole('button', { name: 'Use dark theme' })).toBeVisible()
  })

  it('works when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    await renderToggle()
    await userEvent.click(screen.getByRole('button', { name: 'Use light theme' }))
    expect(root).toHaveClass('light')
  })
})
