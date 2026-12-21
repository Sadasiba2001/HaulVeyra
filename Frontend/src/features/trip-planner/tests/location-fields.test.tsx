import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  chooseLocation,
  failure,
  readQuery,
  renderApp,
  searchResult,
  success,
} from '@/test/render-app'
import { chicago, denver } from '@/test/trip-fixtures'

const springfield = { ...chicago, name: 'Springfield', formatted_address: 'Springfield, IL' }

function getOrigin() {
  return screen.getByRole('combobox', { name: 'Origin' })
}

function getDestination() {
  return screen.getByRole('combobox', { name: 'Destination' })
}

async function waitForDebounce() {
  await new Promise((resolve) => setTimeout(resolve, 400))
}

describe('LocationFields', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00Z') })
    return () => vi.useRealTimers()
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
    expect(await screen.findByText('Choose an origin from the suggestions.')).toBeVisible()
    expect(app.getPlanRequests()).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Clear origin' }))
    expect(getOrigin()).toHaveValue('')
    expect(getOrigin()).toHaveFocus()
  })

  it('swaps the complete locations, including their time zones', async () => {
    renderApp()
    await chooseLocation('Origin', 'chic', /Chicago/)
    await chooseLocation('Destination', 'denv', /Denver/)
    expect(screen.getByText(/CST \(America\/Chicago\)/)).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Swap origin and destination' }))
    expect(getOrigin()).toHaveValue('Denver, CO')
    expect(getDestination()).toHaveValue('Chicago, IL')
    expect(screen.getByText(/MST \(America\/Denver\)/)).toBeVisible()
  })
})
