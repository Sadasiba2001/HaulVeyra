import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InternalAxiosRequestConfig } from 'axios'
import { App } from '@/App'
import { Providers } from '@/app/providers'
import { useLocationPickerStore } from '@/stores/location-picker-store'
import { useMapStore } from '@/stores/map-store'
import { usePreferencesStore } from '@/stores/preferences-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { Coordinates } from '@/types/api'
import type { LocationSuggestion } from '@/types/location'
import type { TripPlan } from '@/types/trip-plan'
import { buildTimeline } from './map-fixtures'
import { healthyBody, mockHttp } from './mock-http'
import { buildPlan, chicago, denver } from './trip-fixtures'

type Responder = Parameters<typeof mockHttp>[0]

interface AppApi {
  search?: Responder
  reverse?: Responder
  plan?: Responder
  timeline?: Responder
}

export function success(data: unknown) {
  return { body: { success: true, message: 'OK', data } }
}

export function failure(status: number, errors: unknown, headers?: Record<string, string>) {
  return { status, headers, body: { success: false, message: 'The backend failed.', errors } }
}

export function searchResult(
  locations: LocationSuggestion[],
  missingHouseNumber: string | null = null,
) {
  return success({
    provider: 'geoapify',
    locations,
    missing_house_number: missingHouseNumber,
    attributions: [{ text: 'Powered by Geoapify', url: 'https://www.geoapify.com/' }],
  })
}

export function readQuery(config: InternalAxiosRequestConfig): string {
  return (config.params as { query: string }).query
}

export function reverseResult(
  location: LocationSuggestion,
  config: InternalAxiosRequestConfig,
  distanceMeters: number | null = 20,
) {
  const point = config.params as Coordinates
  return success({
    provider: 'geoapify',
    location: { ...location, ...point },
    nearest_address: distanceMeters === null ? null : { ...point, distance_meters: distanceMeters },
    attributions: [],
  })
}

function searchKnownLocations(config: InternalAxiosRequestConfig) {
  const query = readQuery(config)
  return searchResult([chicago, denver].filter(({ name }) => name?.toLowerCase().startsWith(query)))
}

export function renderApp({
  search = searchKnownLocations,
  reverse = (config) => reverseResult(chicago, config),
  plan = () => success(buildPlan()),
  timeline = () => success(buildTimeline(buildPlan())),
}: AppApi = {}) {
  useWorkspaceStore.setState(useWorkspaceStore.getInitialState(), true)
  useMapStore.setState(useMapStore.getInitialState(), true)
  useLocationPickerStore.setState(useLocationPickerStore.getInitialState(), true)
  usePreferencesStore.setState({ country: 'US', units: 'imperial' })
  const adapter = mockHttp((config) => {
    if (config.url === '/geocoding/autocomplete/') return search(config)
    if (config.url === '/geocoding/reverse/') return reverse(config)
    if (config.url === '/trips/plan/') return plan(config)
    if (config.url === '/weather/timeline/') return timeline(config)
    return { body: healthyBody }
  })
  const { unmount } = render(<App />, { wrapper: Providers })

  const getCalls = (url: string) =>
    adapter.mock.calls.map(([config]) => config).filter((config) => config.url === url)

  return {
    unmount,
    getAllCalls: () => adapter.mock.calls,
    getSearches: () => getCalls('/geocoding/autocomplete/'),
    getReverseRequests: () =>
      getCalls('/geocoding/reverse/').map(({ params }) => params as Coordinates),
    getPlanRequests: () =>
      getCalls('/trips/plan/').map(({ data }) => JSON.parse(data as string) as unknown),
    getTimelineRequests: () =>
      getCalls('/weather/timeline/').map(({ data }) => JSON.parse(data as string) as unknown),
  }
}

const user = userEvent.setup({ delay: null })

export async function chooseLocation(label: string, text: string, optionName: RegExp) {
  await user.type(screen.getByRole('combobox', { name: label }), text)
  await user.click(await screen.findByRole('option', { name: optionName }))
}

export async function chooseDepartureDate(name: string) {
  await user.click(screen.getByRole('combobox', { name: 'Departure date' }))
  await user.click(await screen.findByRole('option', { name }))
}

export async function chooseDepartureTime(time: string) {
  const input = screen.getByLabelText('Departure time')
  await user.clear(input)
  await user.type(input, time)
}

export async function fillTripForm() {
  await chooseLocation('Origin', 'chic', /Chicago/)
  await chooseLocation('Destination', 'denv', /Denver/)
  await chooseDepartureDate('Tue, Dec 22')
  await chooseDepartureTime('08:00')
  await user.type(screen.getByRole('textbox', { name: 'Cargo weight (lb)' }), '35000')
}

export async function analyzeRoutes() {
  await user.click(screen.getByRole('button', { name: 'Analyze routes' }))
}

export async function renderAnalyzedTrip(
  plan: TripPlan,
  timeline: Responder = () => success(buildTimeline(plan)),
) {
  const app = renderApp({ plan: () => success(plan), timeline })
  await fillTripForm()
  await analyzeRoutes()
  await screen.findByRole('button', { name: 'Edit trip' })
  return app
}
