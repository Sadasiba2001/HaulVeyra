import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeMap, FakeMarker } from '@/test/fake-map'
import { buildMappedPlan } from '@/test/map-fixtures'
import {
  chooseLocation,
  failure,
  renderAnalyzedTrip,
  renderApp,
  reverseResult,
} from '@/test/render-app'
import { chicago, denver, puri } from '@/test/trip-fixtures'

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

type AppOptions = Parameters<typeof renderApp>[0]

const outsideArea = () => failure(400, { code: 'location_outside_supported_area' })
const getField = (name: string) => screen.getByRole('combobox', { name })
const findPopup = (name: string) => screen.findByRole('region', { name })

async function renderMap(options?: AppOptions) {
  const app = renderApp(options)
  await screen.findByRole('button', { name: 'Zoom in' })
  return { ...app, map: FakeMap.instances.at(-1) as FakeMap }
}

function clickMap(map: FakeMap, lng: number, lat: number, target: EventTarget = map.canvas) {
  act(() =>
    map.fire('click', { point: { x: 5, y: 5 }, lngLat: { lng, lat }, originalEvent: { target } }),
  )
}

function dragMarker(label: RegExp, longitude: number, latitude: number) {
  act(() => FakeMarker.find(label)?.drag(longitude, latitude))
}

function stubGeolocation(getCurrentPosition: Geolocation['getCurrentPosition'] | undefined) {
  vi.stubGlobal('isSecureContext', true)
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: getCurrentPosition && { getCurrentPosition },
  })
  if (!getCurrentPosition) Reflect.deleteProperty(navigator, 'geolocation')
}

describe('location picker', () => {
  beforeEach(() => {
    FakeMap.instances = []
    FakeMarker.shown = []
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00Z') })
    return () => vi.useRealTimers()
  })

  it('sets both ends from clicks on the empty map', async () => {
    const { map, getReverseRequests } = await renderMap({
      reverse: (config) => reverseResult(puri, config),
    })

    clickMap(map, 85.82451234, 20.29611234)
    const popup = await findPopup('Selected point')
    expect(await within(popup).findByText('Puri')).toBeVisible()
    expect(popup).toHaveTextContent('Latitude, longitude: 20.29611, 85.82451')
    await userEvent.click(within(popup).getByRole('button', { name: 'Set as origin' }))

    expect(popup).not.toBeInTheDocument()
    expect(getField('Origin')).toHaveValue('Puri, Odisha')
    expect(getField('Country')).toHaveTextContent('India')
    expect(getReverseRequests()).toEqual([{ latitude: 20.296112, longitude: 85.824512 }])
    expect(FakeMarker.find(/^Origin/)?.position).toEqual({ lng: 85.824512, lat: 20.296112 })
    expect(map.easeTo).not.toHaveBeenCalled()
  })

  it('looks up only the last of several quick clicks', async () => {
    const { map, getReverseRequests } = await renderMap()
    clickMap(map, -87, 41)
    clickMap(map, -88, 42)
    clickMap(map, -89, 43)
    await within(await findPopup('Selected point')).findByText('Chicago')
    expect(getReverseRequests()).toEqual([{ latitude: 43, longitude: -89 }])
  })

  it('picks one end from its button and can be canceled', async () => {
    const { map, getReverseRequests } = await renderMap()
    await userEvent.click(screen.getByRole('button', { name: 'Choose the destination on the map' }))
    expect(screen.getByText(/on the map\.$/)).toHaveTextContent(
      'Select the destination on the map.',
    )
    expect(map.canvas.style.cursor).toBe('crosshair')

    await userEvent.keyboard('{Escape}')
    expect(map.canvas.style.cursor).toBe('')
    expect(getReverseRequests()).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Choose the destination on the map' }))
    await userEvent.click(screen.getByRole('button', { name: 'Use map center' }))
    const popup = await findPopup('Selected point')
    expect(within(popup).queryByRole('button', { name: 'Set as origin' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(within(popup).getByRole('button', { name: 'Set as destination' })).toBeEnabled(),
    )
    await userEvent.click(within(popup).getByRole('button', { name: 'Set as destination' }))
    expect(getField('Destination')).toHaveValue('Chicago, IL')
    expect(getReverseRequests()).toEqual([{ latitude: 20.5, longitude: 80.25 }])
  })

  it('uses the exact point when no address is near', async () => {
    const { map } = await renderMap({
      reverse: (config) =>
        reverseResult(
          { ...puri, name: null, formatted_address: '20.29610, 85.82450' },
          config,
          null,
        ),
    })
    clickMap(map, 85.8245, 20.2961)
    expect(await screen.findByText(/No address found here/)).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Set as origin' }))
    expect(getField('Origin')).toHaveValue('20.29610, 85.82450')
  })

  it('explains a point outside the supported countries', async () => {
    const { map } = await renderMap({ reverse: outsideArea })
    clickMap(map, 88, 15)
    const popup = await findPopup('Selected point')
    expect(
      await within(popup).findByText(/not on land in the United States or India/),
    ).toBeVisible()
    expect(within(popup).queryByRole('button', { name: /Set as/ })).not.toBeInTheDocument()
    await userEvent.click(within(popup).getByRole('button', { name: 'Close selected point' }))
    expect(popup).not.toBeInTheDocument()
  })

  it('updates the field and time zone after a marker is dragged', async () => {
    const { map, getReverseRequests } = await renderMap({
      reverse: (config) => reverseResult(denver, config),
    })
    await chooseLocation('Origin', 'chic', /Chicago/)
    const cameraMoves = map.easeTo.mock.calls.length
    dragMarker(/^Origin/, -105, 39.7)

    await waitFor(() => expect(getField('Origin')).toHaveValue('Denver, CO'))
    expect(screen.getByText('Local time in Denver (MST)')).toBeVisible()
    expect(getReverseRequests()).toEqual([{ latitude: 39.7, longitude: -105 }])
    expect(map.easeTo).toHaveBeenCalledTimes(cameraMoves)
    expect(screen.queryByRole('region', { name: 'Moved marker' })).not.toBeInTheDocument()
  })

  it.each([
    ['the area is not supported', outsideArea, /not on land/],
    [
      'the other end is in another country',
      (config: Parameters<typeof reverseResult>[1]) => reverseResult(puri, config),
      /must be in the same country/,
    ],
  ])('puts a moved marker back when %s', async (_, reverse, message) => {
    await renderMap({ reverse })
    await chooseLocation('Origin', 'chic', /Chicago/)
    await chooseLocation('Destination', 'denv', /Denver/)
    dragMarker(/^Destination/, 85.8, 20.2)

    const popup = await findPopup('Moved marker')
    expect(await within(popup).findByText(message)).toBeVisible()
    expect(getField('Destination')).toHaveValue('Denver, CO')
    const [, putBack] = within(popup).getAllByRole('button', { name: 'Put the marker back' })
    await userEvent.click(putBack as HTMLElement)
    expect(FakeMarker.find(/^Destination/)?.position).toEqual({
      lng: denver.longitude,
      lat: denver.latitude,
    })
  })

  it('marks the analysis as outdated without a new route request', async () => {
    const app = await renderAnalyzedTrip(buildMappedPlan())
    await screen.findByRole('button', { name: 'Fit routes' })
    expect(screen.queryByText(/Trip changed/)).not.toBeInTheDocument()

    dragMarker(/^Origin/, chicago.longitude + 0.1, chicago.latitude)
    expect(await screen.findByText(/Trip changed\. Analyze routes again/)).toBeVisible()
    expect(screen.getByText('Previous analysis: Chicago, IL to Denver, CO')).toBeVisible()
    expect(screen.getByText(/The map still shows the previous analysis/)).toBeVisible()
    expect(app.getPlanRequests()).toHaveLength(1)

    await userEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    expect(FakeMarker.find(/^Origin/)?.position.lng).toBe(chicago.longitude)
    expect(screen.queryByText(/Trip changed/)).not.toBeInTheDocument()
  })

  it('keeps marker clicks away from the empty map', async () => {
    const { map } = await renderMap()
    clickMap(map, -87, 41, document.createElement('div'))
    expect(screen.queryByRole('region', { name: 'Selected point' })).not.toBeInTheDocument()
  })

  it('asks for the device position only on request and offers it for confirmation', async () => {
    const getCurrentPosition = vi.fn((onSuccess: PositionCallback) =>
      onSuccess({
        coords: { latitude: 41.9, longitude: -87.6, accuracy: 25 },
      } as GeolocationPosition),
    )
    stubGeolocation(getCurrentPosition)
    const { map } = await renderMap()
    expect(getCurrentPosition).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Use my location as the origin' }))
    const popup = await findPopup('Your location')
    expect(popup).toHaveTextContent('accurate to about 82 ft')
    expect(map.easeTo).toHaveBeenCalled()
    await waitFor(() =>
      expect(within(popup).getByRole('button', { name: 'Set as origin' })).toBeEnabled(),
    )
    await userEvent.click(within(popup).getByRole('button', { name: 'Set as origin' }))
    expect(getField('Origin')).toHaveValue('Chicago, IL')
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(localStorage)).not.toContain('41.9')
  })

  it.each([
    [1, /Location access is blocked/],
    [2, /not available right now/],
    [3, /took too long/],
  ])('explains the position error %i', async (code, message) => {
    stubGeolocation((_, onError) => onError?.({ code } as GeolocationPositionError))
    await renderMap()
    await userEvent.click(screen.getByRole('button', { name: 'Use my location as the origin' }))
    expect(await screen.findByText(message)).toBeVisible()
  })

  it('explains an unsupported browser and an insecure page', async () => {
    stubGeolocation(undefined)
    await renderMap()
    await userEvent.click(screen.getByRole('button', { name: 'Show my location' }))
    expect(await screen.findByText(/browser cannot find your location/)).toBeVisible()

    vi.stubGlobal('isSecureContext', false)
    await userEvent.click(screen.getByRole('button', { name: 'Show my location' }))
    expect(await screen.findByText(/secure \(HTTPS\) page/)).toBeVisible()
  })
})
