import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InternalAxiosRequestConfig } from 'axios'
import { App } from '@/App'
import { Providers } from '@/app/providers'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { LocationSuggestion } from '@/types/location'
import type { TripPlan } from '@/types/trip-plan'
import { healthyBody, mockHttp } from './mock-http'
import { buildPlan, chicago, denver } from './trip-fixtures'

type Responder = Parameters<typeof mockHttp>[0]

interface AppApi {
  search?: Responder
  plan?: Responder
}

export function success(data: unknown) {
  return { body: { success: true, message: 'OK', data } }
}

export function failure(status: number, errors: unknown, headers?: Record<string, string>) {
  return { status, headers, body: { success: false, message: 'The backend failed.', errors } }
}

export function searchResult(locations: LocationSuggestion[]) {
  return success({
    provider: 'geoapify',
    locations,
    attributions: [{ text: 'Powered by Geoapify', url: 'https://www.geoapify.com/' }],
  })
}

export function readQuery(config: InternalAxiosRequestConfig): string {
  return (config.params as { query: string }).query
}

function searchKnownLocations(config: InternalAxiosRequestConfig) {
  const query = readQuery(config)
  return searchResult([chicago, denver].filter(({ name }) => name?.toLowerCase().startsWith(query)))
}

export function renderApp({
  search = searchKnownLocations,
  plan = () => success(buildPlan()),
}: AppApi = {}) {
  useWorkspaceStore.setState(useWorkspaceStore.getInitialState(), true)
  const adapter = mockHttp((config) => {
    if (config.url === '/geocoding/autocomplete/') return search(config)
    if (config.url === '/trips/plan/') return plan(config)
    return { body: healthyBody }
  })
  render(<App />, { wrapper: Providers })

  const getCalls = (url: string) =>
    adapter.mock.calls.map(([config]) => config).filter((config) => config.url === url)

  return {
    getAllCalls: () => adapter.mock.calls,
    getSearches: () => getCalls('/geocoding/autocomplete/'),
    getPlanRequests: () =>
      getCalls('/trips/plan/').map(({ data }) => JSON.parse(data as string) as unknown),
  }
}

export async function chooseLocation(label: string, text: string, optionName: RegExp) {
  await userEvent.type(screen.getByRole('combobox', { name: label }), text)
  await userEvent.click(await screen.findByRole('option', { name: optionName }))
}

export async function chooseDepartureDate(name: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Departure date' }))
  await userEvent.click(await screen.findByRole('option', { name }))
}

export async function chooseDepartureTime(time: string) {
  const input = screen.getByLabelText('Departure time')
  await userEvent.clear(input)
  await userEvent.type(input, time)
}

export async function fillTripForm() {
  await chooseLocation('Origin', 'chic', /Chicago/)
  await chooseLocation('Destination', 'denv', /Denver/)
  await chooseDepartureDate('Tue, Dec 22')
  await chooseDepartureTime('08:00')
  await userEvent.type(screen.getByRole('textbox', { name: 'Cargo weight (lb)' }), '35000')
}

export async function analyzeRoutes() {
  await userEvent.click(screen.getByRole('button', { name: 'Analyze routes' }))
}

export async function renderAnalyzedTrip(plan: TripPlan) {
  const app = renderApp({ plan: () => success(plan) })
  await fillTripForm()
  await analyzeRoutes()
  await screen.findByRole('button', { name: 'Edit trip' })
  return app
}
