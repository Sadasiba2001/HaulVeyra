import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  analyzeRoutes,
  chooseDepartureDate,
  chooseDepartureTime,
  chooseLocation,
  fillTripForm,
  renderApp,
  searchResult,
  success,
} from '@/test/render-app'
import { buildPlan, chicago } from '@/test/trip-fixtures'

function setNow(now: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) })
}

describe('trip planning', () => {
  beforeEach(() => {
    setNow('2026-12-21T12:00:00Z')
    return () => vi.useRealTimers()
  })

  it('sends one request with the time at the origin and shows the results', async () => {
    const app = renderApp()
    await fillTripForm()
    await userEvent.dblClick(screen.getByRole('button', { name: 'Analyze routes' }))

    expect(await screen.findByRole('heading', { name: 'Compare routes' })).toHaveFocus()
    expect(app.getPlanRequests()).toEqual([
      {
        origin: { latitude: 41.87556, longitude: -87.62442 },
        destination: { latitude: 39.73924, longitude: -104.98486 },
        departure_time: '2026-12-22T08:00:00-06:00',
        cargo_weight_lb: 35_000,
        checkpoint_interval_miles: 25,
      },
    ])
  })

  it('explains missing fields and does not send a request', async () => {
    const app = renderApp()
    await analyzeRoutes()

    expect(
      await screen.findByText('Choose an origin from the suggestions or the map.'),
    ).toBeVisible()
    expect(screen.getByText('Choose a destination from the suggestions or the map.')).toBeVisible()
    expect(screen.getByText('Choose a departure date.')).toBeVisible()
    expect(screen.getByText('Enter the cargo weight.')).toBeVisible()
    expect(app.getPlanRequests()).toHaveLength(0)
  })

  it('checks the departure again when the origin changes', async () => {
    setNow('2026-12-22T14:30:00Z')
    renderApp()
    await chooseLocation('Origin', 'denv', /Denver/)
    await chooseLocation('Destination', 'chic', /Chicago/)
    await chooseDepartureDate('Tue, Dec 22')
    await chooseDepartureTime('08:00')
    expect(screen.queryByText(/already passed at the origin/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Swap origin and destination' }))
    expect(await screen.findByText(/already passed at the origin/)).toBeVisible()
  })

  it('asks for the time zone when the provider does not know it', async () => {
    renderApp({ search: () => searchResult([{ ...chicago, timezone: null }]) })
    await chooseLocation('Origin', 'chic', /Chicago/)
    expect(screen.getByRole('combobox', { name: 'Departure date' })).toBeDisabled()

    await userEvent.click(screen.getByRole('combobox', { name: 'Origin time zone' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Central' }))
    expect(screen.getByRole('combobox', { name: 'Departure date' })).toBeEnabled()
    expect(screen.getByText('Local time in Chicago (CST)')).toBeVisible()
  })

  it('lets the user choose between two equal clock times', async () => {
    setNow('2026-10-28T12:00:00Z')
    const app = renderApp()
    await chooseLocation('Origin', 'chic', /Chicago/)
    await chooseLocation('Destination', 'denv', /Denver/)
    await chooseDepartureDate('Sun, Nov 1')
    await chooseDepartureTime('01:30')
    await userEvent.type(screen.getByLabelText('Cargo weight (lb)'), '0')
    await userEvent.click(await screen.findByRole('radio', { name: '01:30 CST' }))
    await analyzeRoutes()

    await screen.findByRole('button', { name: 'Edit trip' })
    expect(app.getPlanRequests()).toMatchObject([
      { departure_time: '2026-11-01T01:30:00-06:00', cargo_weight_lb: 0 },
    ])
  })

  it('cancels a running analysis and keeps the entered values', async () => {
    let signal: unknown
    renderApp({
      plan: (config) => {
        signal = config.signal
        return new Promise(() => undefined)
      },
    })
    await fillTripForm()
    await analyzeRoutes()

    expect(await screen.findByText('Analyzing routes')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Analyze routes' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Cargo weight (lb)')).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel analysis' }))
    expect(await screen.findByText(/Analysis canceled/)).toBeVisible()
    expect(signal).toMatchObject({ aborted: true })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Cargo weight (lb)')).toHaveValue('35,000')
    expect(screen.getByRole('combobox', { name: 'Origin' })).toHaveValue('Chicago, IL')
  })

  it('keeps the results while the trip is edited until it is analyzed again', async () => {
    const app = renderApp({
      plan: () => success(buildPlan()),
    })
    await fillTripForm()
    await analyzeRoutes()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit trip' }))

    const cargo = screen.getByLabelText('Cargo weight (lb)')
    expect(screen.getByRole('combobox', { name: 'Origin' })).toHaveValue('Chicago, IL')
    expect(screen.getByLabelText('Departure time')).toHaveValue('08:00')
    expect(cargo).toHaveValue('35,000')

    await userEvent.clear(cargo)
    await userEvent.type(cargo, '20000')
    expect(screen.getByText('Previous analysis: Chicago, IL to Denver, CO')).toBeVisible()
    expect(app.getPlanRequests()).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(await screen.findByRole('button', { name: 'Edit trip' })).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Edit trip' }))
    expect(screen.getByLabelText('Cargo weight (lb)')).toHaveValue('35,000')

    await analyzeRoutes()
    await waitFor(() => expect(app.getPlanRequests()).toHaveLength(2))
  })

  it('sends metric input in the units of the backend', async () => {
    const app = renderApp()
    await userEvent.click(screen.getByRole('button', { name: 'Use kilometers and kilograms' }))
    await chooseLocation('Origin', 'chic', /Chicago/)
    await chooseLocation('Destination', 'denv', /Denver/)
    await chooseDepartureDate('Tue, Dec 22')
    await chooseDepartureTime('08:00')
    await userEvent.type(screen.getByLabelText('Cargo weight (kg)'), '16,000')
    await analyzeRoutes()

    expect(await screen.findByRole('heading', { name: 'Compare routes' })).toBeVisible()
    const [request] = app.getPlanRequests() as { cargo_weight_lb: number }[]
    expect(request).toMatchObject({ checkpoint_interval_miles: 25 })
    expect(request?.cargo_weight_lb).toBeCloseTo(35_273.96, 2)
    const requestCount = app.getAllCalls().length

    await userEvent.click(screen.getByRole('button', { name: 'Use miles and pounds' }))
    expect(screen.getByText(/35,000 lb/)).toBeVisible()
    expect(app.getAllCalls()).toHaveLength(requestCount)
  })
})
