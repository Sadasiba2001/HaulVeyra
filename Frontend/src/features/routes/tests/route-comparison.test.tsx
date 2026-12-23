import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderAnalyzedTrip } from '@/test/render-app'
import { buildDistribution, buildPlan, buildRoute } from '@/test/trip-fixtures'
import type { Recommendation } from '@/types/trip-plan'

const noRecommendation: Recommendation = {
  outcome: 'insufficient_weather_data',
  route_id: null,
  is_provisional: false,
  provisional_reason: null,
  explanation: 'No route has enough weather data.',
}

function getCard(number: string): HTMLElement {
  const card = screen.getByRole('button', { name: `Select route ${number}` }).closest('li')
  if (!card) throw new Error('The route card is missing')
  return card
}

function getStrip() {
  return screen.getByRole('region', { name: 'Selected route summary' })
}

describe('route comparison', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T12:00:00Z') })
    return () => vi.useRealTimers()
  })

  it.each([1, 2, 3])('shows only the %i returned routes', async (count) => {
    const routes = [1, 2, 3].slice(0, count).map((number) => buildRoute(number))
    await renderAnalyzedTrip(buildPlan({ routes }))
    expect(screen.getAllByRole('button', { name: /Select route/ })).toHaveLength(count)
    expect(screen.queryAllByText('Fastest')).toHaveLength(count > 1 ? 1 : 0)
  })

  it('marks only the fastest route when times differ by seconds', async () => {
    const routes = [
      buildRoute(1, { duration_seconds: 7220 }),
      buildRoute(2, { duration_seconds: 7190 }),
    ]
    await renderAnalyzedTrip(buildPlan({ routes }))
    expect(within(getCard('01')).queryByText('Fastest')).not.toBeInTheDocument()
    expect(within(getCard('02')).getByText('Fastest')).toBeVisible()
  })

  it('marks every route that shares the shortest time', async () => {
    const routes = [7200, 7200, 7201].map((duration_seconds, index) =>
      buildRoute(index + 1, { duration_seconds }),
    )
    await renderAnalyzedTrip(buildPlan({ routes }))
    expect(screen.getAllByText('Fastest')).toHaveLength(2)
    expect(within(getCard('03')).queryByText('Fastest')).not.toBeInTheDocument()
  })

  it('changes the selection and strip without a request or a new recommendation', async () => {
    const app = await renderAnalyzedTrip(buildPlan())
    const callsBefore = app.getAllCalls().length
    expect(within(getCard('01')).getByRole('button')).toHaveAttribute('aria-pressed', 'true')
    expect(getStrip()).toHaveTextContent('1,001 mi')
    expect(getStrip()).toHaveTextContent('Arrival / MST')
    expect(getStrip()).toHaveTextContent('Dec 23, 00:30')

    within(getCard('02')).getByRole('button').focus()
    await userEvent.keyboard('{Enter}')
    expect(within(getCard('02')).getByRole('button')).toHaveAttribute('aria-pressed', 'true')
    expect(within(getCard('01')).getByRole('button')).toHaveAttribute('aria-pressed', 'false')
    expect(getStrip()).toHaveTextContent('1,002 mi')
    expect(getStrip()).toHaveTextContent('Dec 23, 01:30')
    expect(within(getCard('01')).getByText('Recommended')).toBeVisible()
    expect(within(getCard('02')).queryByText('Recommended')).not.toBeInTheDocument()
    expect(app.getAllCalls()).toHaveLength(callsBefore)
  })

  it('shows the risk by distance and the backend reasons', async () => {
    const distribution = buildDistribution({ severe: 42, high: 8.5, low: 900, unknown: 50 })
    await renderAnalyzedTrip(
      buildPlan({ routes: [buildRoute(1, {}, { risk_distribution: distribution })] }),
    )

    const items = within(
      screen.getByRole('list', { name: 'Weather risk by distance' }),
    ).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Low 900 mi',
      'High 8.5 mi',
      'Severe 42 mi',
      'Unknown 50 mi',
    ])
    expect(screen.getByText('Route 01 has fewer Severe miles than route 02.')).toBeVisible()
    expect(within(getCard('01')).getByText('Reason for route 01.')).toBeVisible()
  })

  it('shows the recommendation reason once when the route repeats it', async () => {
    const explanation = 'route-1 has the shortest travel time.'
    const { recommendation } = buildPlan()
    await renderAnalyzedTrip(
      buildPlan({
        recommendation: { ...recommendation, explanation },
        routes: [buildRoute(1, { recommendation_reason: explanation })],
      }),
    )
    expect(screen.getAllByText('Route 01 has the shortest travel time.')).toHaveLength(1)
  })

  it('does not invent a distribution when the backend has none', async () => {
    await renderAnalyzedTrip(buildPlan({ routes: [buildRoute(1, {}, { risk_distribution: [] })] }))
    expect(screen.getByText('Risk by distance is unavailable.')).toBeVisible()
    expect(within(getCard('01')).getAllByText('Unavailable')).toHaveLength(2)
  })

  it('marks a provisional recommendation and shows its reason once', async () => {
    const reason = 'route-2 has incomplete weather.'
    await renderAnalyzedTrip(
      buildPlan({
        analysis_status: 'partial',
        warnings: [reason, 'Only two distinct routes exist.'],
        recommendation: {
          outcome: 'recommended',
          route_id: 'route-1',
          is_provisional: true,
          provisional_reason: reason,
          explanation: 'route-1 is the safest complete route.',
        },
        routes: [
          buildRoute(1),
          buildRoute(
            2,
            {},
            {
              overall_risk: 'unknown',
              eligibility: 'incomplete_weather',
              weather_completeness_percent: 62.5,
              incomplete_weather_miles: 375,
              exclusion_reasons: [
                {
                  code: 'provider_unavailable',
                  message: 'The weather provider did not answer.',
                  checkpoint_count: 15,
                },
              ],
            },
          ),
        ],
      }),
    )

    expect(within(getCard('01')).getByText('Provisional')).toBeVisible()
    expect(within(getCard('02')).getByText('Incomplete weather')).toBeVisible()
    expect(getCard('02')).toHaveTextContent('Affects 15 checkpoints.')
    expect(screen.getAllByText('Route 02 has incomplete weather.')).toHaveLength(1)
    expect(screen.getByText('Only two distinct routes exist.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Check missing data again' })).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Select route 02' }))
    expect(getCard('02')).toHaveTextContent('62.5%')
    expect(getCard('02')).toHaveTextContent('375 mi incomplete')
  })

  it('lets the user inspect routes when none is recommended', async () => {
    await renderAnalyzedTrip(
      buildPlan({
        recommendation: noRecommendation,
        routes: [buildRoute(1, { is_recommended: false })],
      }),
    )
    expect(screen.getByText('No route can be recommended')).toBeVisible()
    expect(screen.queryByText('Recommended')).not.toBeInTheDocument()
    expect(getStrip()).toBeVisible()
  })

  it('never shows an excluded route as recommended', async () => {
    await renderAnalyzedTrip(
      buildPlan({
        recommendation: { ...noRecommendation, outcome: 'do_not_travel' },
        routes: [buildRoute(1, {}, { eligibility: 'no_travel', overall_risk: 'no_travel' })],
        failed_routes: [
          { route_id: 'route-2', code: 'invalid_route_geometry', reason: 'Its path is broken.' },
        ],
      }),
    )
    expect(screen.getByText('Do not travel')).toBeVisible()
    expect(within(getCard('01')).getByText('Excluded')).toBeVisible()
    expect(screen.queryByText('Recommended')).not.toBeInTheDocument()
    expect(screen.getByText('Route 02 could not be analyzed. Its path is broken.')).toBeVisible()
  })
})
