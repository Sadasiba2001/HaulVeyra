import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeMap } from '@/test/fake-map'
import { buildMappedPlan, buildMappedRoute } from '@/test/map-fixtures'
import { renderAnalyzedTrip, renderApp } from '@/test/render-app'

vi.mock('maplibre-gl', () => import('@/test/fake-map'))
vi.mock('../layers/map-images', () => ({ setMapImages: vi.fn() }))
vi.mock('../config/map-palette', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readMapPalette: () => ({
    colors: { land: '#222225' },
    risk: { low: '#111111', severe: '#222222', high: '#333333', unknown: '#444444' },
    read: () => '#555555',
  }),
}))

const plan = buildMappedPlan()

async function renderMap() {
  const app = await renderAnalyzedTrip(plan)
  await screen.findByRole('button', { name: 'Fit routes' })
  const map = FakeMap.instances.at(-1) as FakeMap
  return { ...app, map }
}

function clickFeature(map: FakeMap, layer: string, properties: object) {
  map.queryRenderedFeatures.mockImplementation(((_: unknown, { layers }: { layers: string[] }) =>
    layers.includes(layer) ? [{ layer: { id: layer }, properties }] : []) as () => unknown[])
  act(() => map.fire('click', { point: { x: 5, y: 5 } }))
}

const getCard = (number: string) => screen.getByRole('button', { name: `Select route ${number}` })

describe('map workspace', () => {
  beforeEach(() => {
    FakeMap.instances = []
  })

  it('keeps one map through selection, layer, hour and theme changes', async () => {
    const { map } = await renderMap()
    const dataUpdates = map.source.setData.mock.calls.length
    const fits = map.fitBounds.mock.calls.length
    const moves = map.easeTo.mock.calls.length

    await userEvent.click(getCard('02'))
    await userEvent.click(screen.getByRole('radio', { name: 'Wind' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Forecast 0–48 h' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next hour' }))
    await userEvent.click(screen.getByRole('button', { name: 'Use light theme' }))
    await userEvent.click(screen.getByRole('button', { name: 'Use dark theme' }))

    expect(FakeMap.instances).toHaveLength(1)
    expect(map.addLayer).toHaveBeenCalledTimes(1)
    expect(map.source.setData).toHaveBeenCalledTimes(dataUpdates)
    expect(map.fitBounds).toHaveBeenCalledTimes(fits)
    expect(map.easeTo).toHaveBeenCalledTimes(moves)
  })

  it('keeps cards and map in sync without another request', async () => {
    const { map, getAllCalls } = await renderMap()
    await waitFor(() => expect(getAllCalls().length).toBeGreaterThan(3))
    const requests = getAllCalls().length

    await userEvent.click(getCard('02'))
    expect(map.setGlobalStateProperty).toHaveBeenLastCalledWith('selectedRouteId', 'route-2')

    clickFeature(map, 'route-hit', { id: 'route-1', routeId: 'route-1' })
    expect(getCard('01')).toHaveAttribute('aria-pressed', 'true')

    await userEvent.hover(getCard('01'))
    expect(map.setGlobalStateProperty).toHaveBeenLastCalledWith('hoveredRouteId', 'route-1')
    expect(getAllCalls()).toHaveLength(requests)
  })

  it('opens a checkpoint from the map and selects its route', async () => {
    const { map } = await renderMap()
    clickFeature(map, 'checkpoints', { id: 'route-2-checkpoint-2', routeId: 'route-2' })

    const details = screen.getByRole('complementary', { name: 'Checkpoint 2, route 02' })
    expect(details).toHaveTextContent('Reason for checkpoint 2.')
    expect(getCard('02')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(details).getByRole('button', { name: /Close/ }))
    expect(details).not.toBeInTheDocument()
  })

  it('changes only the checkpoints whose risk changed', async () => {
    const { map } = await renderMap()
    map.source.updateData.mockClear()
    await userEvent.click(screen.getByRole('radio', { name: 'Forecast 0–48 h' }))
    await screen.findByRole('slider')

    await waitFor(() => expect(map.source.updateData).toHaveBeenCalled())
    const [diff] = map.source.updateData.mock.lastCall as [{ update: { id: string }[] }]
    expect(diff.update.map(({ id }) => id)).toEqual([
      'route-1-checkpoint-2',
      'route-2-checkpoint-2',
    ])
  })

  it('shows and hides map parts', async () => {
    const { map } = await renderMap()
    await userEvent.click(screen.getByRole('button', { name: 'Map view' }))
    await userEvent.click(screen.getByRole('switch', { name: 'Checkpoints' }))
    expect(map.setLayoutProperty).toHaveBeenLastCalledWith(
      'checkpoint-selected',
      'visibility',
      'none',
    )
    await userEvent.click(screen.getByRole('switch', { name: 'All routes' }))
    expect(map.setGlobalStateProperty).toHaveBeenLastCalledWith('areAlternativesVisible', false)
  })

  it('fits again after a resize until the user moves the map', async () => {
    const { map } = await renderMap()
    map.fitBounds.mockClear()
    map.fire('resize')
    expect(map.fitBounds).toHaveBeenCalledTimes(1)

    map.fire('movestart', { originalEvent: {} })
    map.fire('resize')
    expect(map.fitBounds).toHaveBeenCalledTimes(1)
  })

  it('offers a retry when the background map fails and clears it on success', async () => {
    const { map } = await renderMap()
    act(() => map.fire('error'))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(map.source.setUrl).toHaveBeenCalledTimes(1)

    act(() => map.fire('sourcedata', { sourceId: 'openmaptiles', tile: {} }))
    expect(screen.queryByText(/background map did not load/)).not.toBeInTheDocument()
  })

  it('says when a road line cannot be drawn', async () => {
    const broken = {
      ...buildMappedRoute(2),
      geometry: { encoded_polyline: '_p~iF', precision: 6 },
    }
    await renderAnalyzedTrip(buildMappedPlan({ routes: [buildMappedRoute(1), broken] }))
    expect(await screen.findByText(/road line for route 02 could not be drawn/)).toBeVisible()
  })

  it('hides the trip panel in full screen and returns with Escape', async () => {
    await renderMap()
    await userEvent.click(screen.getByRole('button', { name: 'Full screen map' }))
    expect(screen.queryByRole('complementary', { name: 'Your trip' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('complementary', { name: 'Your trip' })).toBeVisible()
  })

  it('removes the map and its trip listeners when the page closes', async () => {
    const { map, unmount } = await renderMap()
    const listeners = map.countListeners()
    unmount()
    expect(map.remove).toHaveBeenCalledTimes(1)
    expect(map.countListeners()).toBeLessThan(listeners)
    expect(map.listeners.get('click')?.size).toBe(0)
    expect(map.listeners.get('resize')?.size).toBe(0)
  })

  it('shows the map before a trip is planned', async () => {
    renderApp()
    expect(await screen.findByRole('button', { name: 'Zoom in' })).toBeVisible()
    expect(screen.getByRole('list', { name: 'Map credits' })).toHaveTextContent('© OpenStreetMap')
    expect(screen.queryByRole('radio', { name: 'Risk' })).not.toBeInTheDocument()
  })
})
