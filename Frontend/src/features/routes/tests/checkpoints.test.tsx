import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { buildMappedPlan, buildMappedRoute } from '@/test/map-fixtures'
import { renderAnalyzedTrip } from '@/test/render-app'
import { setViewportWidth } from '@/test/viewport'
import type { Checkpoint } from '@/types/trip-plan'

const getBrowser = () => screen.getByRole('region', { name: /Checkpoints on route/ })

async function openList() {
  await userEvent.click(within(getBrowser()).getByRole('button', { name: /List all/ }))
}

function buildPlanWithMissingWeather() {
  const route = buildMappedRoute(1, ['unknown', 'low'])
  const first = route.checkpoints[0] as Checkpoint
  first.weather = {
    ...first.weather,
    status: 'unavailable',
    issue: 'outside_forecast_range',
    wind_speed_mph: null,
    wind_gust_mph: null,
    rain_in_per_hour: null,
    snowfall_in_per_hour: null,
  }
  return buildMappedPlan({ routes: [route] })
}

describe('checkpoints', () => {
  it('lists hazardous sections and opens the first checkpoint', async () => {
    const route = buildMappedRoute(1)
    route.risk_summary.hazardous_sections = [
      {
        risk_level: 'severe',
        hazards: ['wind'],
        start_checkpoint_id: 'route-1-checkpoint-2',
        end_checkpoint_id: 'route-1-checkpoint-3',
        start_mile: 100,
        end_mile: 200,
        length_miles: 100,
        start_time: '2026-12-22T16:00:00Z',
        end_time: '2026-12-22T18:00:00Z',
      },
    ]
    await renderAnalyzedTrip(buildMappedPlan({ routes: [route] }))
    const sections = within(getBrowser()).getByRole('list', { name: 'Hazardous sections' })
    await userEvent.click(within(sections).getByRole('button', { name: /Wind for 100 mi/ }))

    const details = screen.getByRole('complementary', { name: 'Checkpoint 2, route 01' })
    expect(details).toHaveTextContent('Dec 22, 10:00 CST')
    expect(details).toHaveTextContent('Dec 22, 09:00 MST')
    expect(details).toHaveTextContent('Wind, raised by cargo weight')
  })

  it('says when weather is unavailable and never calls it Low', async () => {
    await renderAnalyzedTrip(buildPlanWithMissingWeather())
    await openList()
    await userEvent.click(within(getBrowser()).getByRole('button', { name: /^1/ }))

    const details = screen.getByRole('complementary', { name: 'Checkpoint 1, route 01' })
    expect(within(details).getAllByText('Unavailable')).toHaveLength(4)
    expect(details).toHaveTextContent('This time is outside the forecast range.')
    expect(within(details).queryByText('Low')).not.toBeInTheDocument()
  })

  it('works from the keyboard and returns focus on Escape', async () => {
    await renderAnalyzedTrip(buildMappedPlan())
    await openList()
    await userEvent.tab()
    await userEvent.tab()
    const row = document.activeElement as HTMLElement
    await userEvent.keyboard('{Enter}')
    const details = screen.getByRole('complementary', { name: /^Checkpoint/ })
    expect(details).toBeVisible()

    details.focus()
    await userEvent.keyboard('{Escape}')
    expect(details).not.toBeInTheDocument()
    expect(row).toBeInTheDocument()
  })

  it('steps through checkpoints and stops at the end', async () => {
    await renderAnalyzedTrip(buildMappedPlan())
    await openList()
    await userEvent.click(within(getBrowser()).getByRole('button', { name: /100 mi/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Next checkpoint' }))
    expect(screen.getByText('3 of 3')).toBeVisible()
    const next = screen.getByRole('button', { name: 'Next checkpoint' })
    expect(next).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(next)
    expect(screen.getByText('3 of 3')).toBeVisible()
  })

  it('opens a bottom sheet on a phone', async () => {
    setViewportWidth(390)
    await renderAnalyzedTrip(buildMappedPlan())
    await openList()
    await userEvent.click(within(getBrowser()).getByRole('button', { name: /100 mi/ }))
    expect(screen.getByRole('dialog', { name: 'Checkpoint 2, route 01' })).toBeVisible()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
