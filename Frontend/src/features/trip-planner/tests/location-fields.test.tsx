import { setViewportWidth } from '@/test/viewport'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  chooseLocation,
  failure,
  readQuery,
  reverseResult,
  renderApp,
  searchResult,
  success,
} from '@/test/render-app'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { bhubaneswarAirport, chicago, denver, puri } from '@/test/trip-fixtures'

const springfield = { ...chicago, name: 'Springfield', formatted_address: 'Springfield, IL' }

function getOrigin() {
  return screen.getByRole('combobox', { name: 'Origin' })
}

function getDestination() {
  return screen.getByRole('combobox', { name: 'Destination' })
}

async function chooseCountry(name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Country' }))
  await userEvent.click(await screen.findByRole('option', { name }))
}

async function waitForDebounce() {
  await new Promise((resolve) => setTimeout(resolve, 400))
}

describe('LocationFields', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00Z') })
    return () => vi.useRealTimers()
  })

  it('makes room for mobile map picking and restores the draft on cancel', async () => {
    setViewportWidth(390)
    renderApp()
    const panel = screen.getByRole('region', { name: 'Your trip' })
    await userEvent.type(getDestination(), 'De')
    await userEvent.click(screen.getByRole('button', { name: 'Origin location options' }))
    await userEvent.click(screen.getByRole('button', { name: 'Choose on map' }))
    expect(useLocationPickerStore.getState().pickingEnd).toBe('origin')
    expect(panel).toHaveAttribute('data-snap-point', 'compact')
    act(() => useLocationPickerStore.getState().close())
    expect(panel).toHaveAttribute('data-snap-point', 'expanded')
    expect(getDestination()).toHaveValue('De')
  })

  it('searches only from three characters and once per pause in typing', async () => {
    const app = renderApp()

    await userEvent.type(getOrigin(), 'ch ')
    await waitForDebounce()
    expect(app.getSearches()).toHaveLength(0)

    await userEvent.type(getOrigin(), '{Backspace}icago')
    await screen.findByRole('option', { name: /Chicago/ })
    expect(app.getSearches().map(readQuery)).toEqual(['chicago'])
    expect(screen.getByRole('link', { name: 'Powered by Geoapify' })).toBeVisible()
  })

  it('cancels an obsolete search and ignores its results', async () => {
    const app = renderApp({
      search: (config) =>
        readQuery(config) === 'spri' ? new Promise(() => undefined) : searchResult([denver]),
    })

    await userEvent.type(getOrigin(), 'spri')
    await waitFor(() => expect(app.getSearches()).toHaveLength(1))
    await userEvent.clear(getOrigin())
    await userEvent.type(getOrigin(), 'denver')

    expect(await screen.findByRole('option', { name: /Denver/ })).toBeVisible()
    expect(app.getSearches()[0]?.signal?.aborted).toBe(true)
  })

  it('reuses the result of a repeated search', async () => {
    const app = renderApp()

    await userEvent.type(getOrigin(), 'chicago')
    await screen.findByRole('option', { name: /Chicago/ })
    await userEvent.type(getOrigin(), '{Backspace}o')
    await waitForDebounce()
    expect(screen.getByRole('option', { name: /Chicago/ })).toBeVisible()
    expect(app.getSearches().filter((call) => readQuery(call) === 'chicago')).toHaveLength(1)
  })

  it('selects with the keyboard and closes with Escape', async () => {
    renderApp({ search: () => searchResult([chicago, springfield]) })

    await userEvent.type(getOrigin(), 'illinois')
    const [first, second] = await screen.findAllByRole('option')
    expect(first).toHaveAttribute('aria-selected', 'true')

    await userEvent.keyboard('{ArrowDown}')
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(getOrigin()).toHaveAttribute('aria-activedescendant', second?.id)
    await userEvent.keyboard('{ArrowDown}{ArrowUp}{Enter}')
    expect(getOrigin()).toHaveValue('Springfield, IL')
    expect(getOrigin()).toHaveFocus()

    await userEvent.type(getDestination(), 'illinois')
    await screen.findAllByRole('option')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument())
    expect(getDestination()).toHaveValue('illinois')
  })

  it('closes on an outside click', async () => {
    renderApp()

    await userEvent.type(getOrigin(), 'chicago')
    await screen.findByRole('option')
    await userEvent.click(screen.getByRole('heading', { name: 'Your trip' }))
    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument())
  })

  it('explains an empty result', async () => {
    renderApp({ search: () => searchResult([]) })

    await userEvent.type(getOrigin(), 'zzzzz')
    expect(await screen.findByText(/No matching places in the United States/)).toBeVisible()
  })

  it('explains rate limiting without an automatic retry and can search again', async () => {
    let isLimited = true
    const app = renderApp({
      search: () =>
        isLimited
          ? failure(429, { code: 'throttled' }, { 'retry-after': '12' })
          : searchResult([chicago]),
    })

    await userEvent.type(getOrigin(), 'chicago')
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 12 seconds')
    expect(app.getSearches()).toHaveLength(1)

    isLimited = false
    await userEvent.click(screen.getByRole('button', { name: 'Search again' }))
    expect(await screen.findByRole('option', { name: /Chicago/ })).toBeVisible()
  })

  it('removes the selected location when its text is edited or cleared', async () => {
    const app = renderApp({ plan: () => success(null) })
    await chooseLocation('Origin', 'chic', /Chicago/)

    await userEvent.type(getOrigin(), '{Backspace}')
    expect(getOrigin()).toHaveValue('Chicago, I')
    await userEvent.click(screen.getByRole('button', { name: 'Analyze routes' }))
    expect(
      await screen.findByText('Choose an origin from the suggestions or the map.'),
    ).toBeVisible()
    expect(app.getPlanRequests()).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Clear origin' }))
    expect(getOrigin()).toHaveValue('')
    expect(getOrigin()).toHaveFocus()
  })

  it('swaps the complete locations, including their time zones', async () => {
    renderApp()
    await chooseLocation('Origin', 'chic', /Chicago/)
    await chooseLocation('Destination', 'denv', /Denver/)
    expect(screen.getByText('Local time in Chicago (CST)')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Swap origin and destination' }))
    expect(getOrigin()).toHaveValue('Denver, CO')
    expect(getDestination()).toHaveValue('Chicago, IL')
    expect(screen.getByText('Local time in Denver (MST)')).toBeVisible()
  })

  it('searches in the chosen country and near the other end of the trip', async () => {
    const app = renderApp({ search: () => searchResult([puri, bhubaneswarAirport]) })
    await chooseCountry('India')

    await userEvent.type(getOrigin(), 'puri')
    const [city, airport] = await screen.findAllByRole('option')
    expect(city).toHaveTextContent('PuriOdisha, IndiaCity')
    expect(airport).toHaveTextContent('Bhubaneswar, Odisha, IndiaAirport')
    expect(app.getSearches()[0]?.params).toMatchObject({ query: 'puri', country: 'IN' })
    expect(app.getSearches()[0]?.params).not.toHaveProperty('near_latitude', expect.anything())

    await userEvent.click(city as HTMLElement)
    expect(getOrigin()).toHaveValue('Puri, Odisha')
    expect(screen.getByText('Local time in Puri (IST)')).toBeVisible()

    await userEvent.type(getDestination(), 'airport')
    await screen.findAllByRole('option')
    expect(app.getSearches()[1]?.params).toMatchObject({
      near_latitude: puri.latitude,
      near_longitude: puri.longitude,
    })
  })

  it('marks partial matches and offers the map when a house number is missing', async () => {
    const street = { ...chicago, name: 'Whitehead Street', type: 'street' as const }
    renderApp({
      search: () =>
        searchResult(
          [
            { ...street, match: 'partial' },
            { ...denver, match: 'full' },
          ],
          '99999',
        ),
    })

    await userEvent.type(getOrigin(), '99999 whitehead')
    const [partial, full] = await screen.findAllByRole('option')
    expect(partial).toHaveTextContent('StreetPartial match')
    expect(full).not.toHaveTextContent('Partial match')
    expect(screen.getByRole('status')).toHaveTextContent('House number 99999 was not found.')

    await userEvent.click(screen.getByRole('button', { name: 'Choose on the map' }))
    await waitFor(() => expect(screen.queryByRole('option')).not.toBeInTheDocument())
    expect(useLocationPickerStore.getState().pickingEnd).toBe('origin')
  })

  it('clears locations of the previous country', async () => {
    renderApp()
    await chooseLocation('Origin', 'chic', /Chicago/)
    await chooseLocation('Destination', 'denv', /Denver/)
    await chooseCountry('India')

    expect(getOrigin()).toHaveValue('')
    expect(getDestination()).toHaveValue('')
    await userEvent.type(getOrigin(), 'zzzzz')
    expect(await screen.findByText(/No matching places in India/)).toBeVisible()
  })

  it('rejects a trip between two countries', async () => {
    const app = renderApp({ search: () => searchResult([chicago, puri]) })
    await chooseLocation('Origin', 'chicago', /Chicago/)
    await chooseLocation('Destination', 'puri', /Puri/)

    expect(await screen.findByText(/must be in the same country/)).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Analyze routes' }))
    expect(app.getPlanRequests()).toHaveLength(0)
  })

  it('finds typed coordinates without a text search and keeps them exactly', async () => {
    const app = renderApp({ reverse: (config) => reverseResult(puri, config) })
    await userEvent.type(getOrigin(), '20.2961, 85.8245')
    const option = await screen.findByRole('option')
    expect(option).toHaveTextContent('Latitude 20.2961, longitude 85.8245')
    await userEvent.click(option)

    expect(getOrigin()).toHaveValue('Puri, Odisha')
    expect(app.getReverseRequests()).toEqual([{ latitude: 20.2961, longitude: 85.8245 }])
    expect(app.getSearches()).toHaveLength(0)
  })

  it('explains invalid coordinates and points outside the supported countries', async () => {
    const app = renderApp({
      reverse: () => failure(400, { code: 'location_outside_supported_area' }),
    })
    await userEvent.type(getOrigin(), '95.1, 85.8')
    expect(await screen.findByText(/Latitude goes from -90 to 90/)).toBeVisible()
    expect(app.getReverseRequests()).toHaveLength(0)

    await userEvent.clear(getOrigin())
    await userEvent.type(getOrigin(), '15.5, 88.2')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This point is not on land in the United States or India.',
    )
    expect(app.getSearches()).toHaveLength(0)
  })
})
