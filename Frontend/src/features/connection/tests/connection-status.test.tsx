import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Providers } from '@/app/providers'
import { healthyBody, mockHttp } from '@/test/mock-http'
import { ConnectionStatus } from '../components/connection-status'

function renderStatus() {
  render(<ConnectionStatus />, { wrapper: Providers })
}

const unavailable = {
  status: 500,
  body: { success: false, message: 'Something failed', errors: { code: 'internal_server_error' } },
  headers: { 'x-request-id': 'request-500' },
}

describe('ConnectionStatus', () => {
  it('shows a loading state while the check is running', async () => {
    mockHttp(() => new Promise(() => undefined))
    renderStatus()

    await userEvent.click(screen.getByRole('button', { name: 'Planning service: Checking' }))
    expect(screen.getByRole('status')).toHaveTextContent('Checking the planning service')
  })

  it('reads the health endpoint and shows the service details', async () => {
    const adapter = mockHttp(() => ({ body: healthyBody }))
    renderStatus()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Planning service: Connected' }),
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('HaulVeyra planning service')
    expect(adapter.mock.calls[0]?.[0].url).toBe('/health/')
  })

  it('explains a failure and recovers when the user tries again', async () => {
    mockHttp(() => unavailable)
    renderStatus()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Planning service: Unavailable' }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Something failed')
    expect(screen.getByRole('alert')).toHaveTextContent('request-500')

    mockHttp(() => ({ body: healthyBody }))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('HaulVeyra planning service')).toBeVisible()
  })
})
