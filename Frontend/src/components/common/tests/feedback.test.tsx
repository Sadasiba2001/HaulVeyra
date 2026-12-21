import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from '../empty-state'
import { ErrorNotice } from '../error-notice'
import { LoadingState } from '../loading-state'

describe('feedback components', () => {
  it('announces what is loading', () => {
    render(<LoadingState label="Loading routes" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading routes')
  })

  it('explains an empty area', () => {
    render(<EmptyState icon={Route} title="No trip" description="Plan one first." />)
    expect(screen.getByRole('heading', { name: 'No trip' })).toBeVisible()
    expect(screen.getByText('Plan one first.')).toBeVisible()
  })

  it('shows the error with its request ID and retries from the keyboard', async () => {
    const onRetry = vi.fn()
    render(<ErrorNotice title="Failed" message="Offline" requestId="abc12345" onRetry={onRetry} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Request ID abc12345')
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('has no retry button without an action', () => {
    render(<ErrorNotice title="Failed" message="Offline" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
