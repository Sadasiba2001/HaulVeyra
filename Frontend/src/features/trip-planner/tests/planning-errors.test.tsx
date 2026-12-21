import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { analyzeRoutes, failure, fillTripForm, renderApp } from '@/test/render-app'

describe('trip planning errors', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00Z') })
    return () => vi.useRealTimers()
  })

  it('shows backend validation messages at their fields', async () => {
    renderApp({
      plan: () =>
        failure(400, {
          origin: { latitude: ['Origin latitude is wrong.'] },
          departure_time: ['Departure is too far ahead.'],
          non_field_errors: ['The trip cannot be planned.'],
        }),
    })
    await fillTripForm()
    await analyzeRoutes()

    expect(await screen.findByText('Origin latitude is wrong.')).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Origin' })).toBeInvalid()
    expect(screen.getByText('Departure is too far ahead.')).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('The trip cannot be planned.')
  })

  it('counts down before another attempt after 429', async () => {
    renderApp({ plan: () => failure(429, { code: 'throttled' }, { 'retry-after': '30' }) })
    await fillTripForm()
    await analyzeRoutes()

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests')
    expect(screen.getByRole('button', { name: 'Analyze again in 30 s' })).toBeDisabled()

    vi.setSystemTime(Date.now() + 31_000)
    expect(
      await screen.findByRole('button', { name: 'Analyze routes' }, { timeout: 2000 }),
    ).toBeEnabled()
  })

  it.each([
    [413, 'request_too_large', 'The backend failed.'],
    [500, 'internal_server_error', 'The backend failed.'],
    [502, 'external_service_error', 'Routing or weather data is unavailable'],
    [503, 'external_service_unavailable', 'Routing or weather data is unavailable'],
    [504, 'external_service_timeout', 'Routing or weather data is unavailable'],
    [422, 'route_not_found', 'Try a different origin or destination.'],
  ])('explains status %i without retrying', async (status, code, message) => {
    const app = renderApp({ plan: () => failure(status, { code }) })
    await fillTripForm()
    await analyzeRoutes()

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(app.getPlanRequests()).toHaveLength(1)
    expect(screen.getByLabelText('Cargo weight (lb)')).toHaveValue('35,000')
  })

  it('explains a lost connection', async () => {
    renderApp({ plan: () => Promise.reject(new Error('offline')) })
    await fillTripForm()
    await analyzeRoutes()
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be analyzed')
  })
})
