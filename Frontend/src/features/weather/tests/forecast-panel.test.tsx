import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMapStore } from '@/stores/map-store'
import { buildMappedPlan, buildTimeline } from '@/test/map-fixtures'
import { analyzeRoutes, failure, renderAnalyzedTrip, success } from '@/test/render-app'

const plan = buildMappedPlan()
const getHour = () => useMapStore.getState().forecastHour

async function openForecast(timeline?: Parameters<typeof renderAnalyzedTrip>[1]) {
  const app = await renderAnalyzedTrip(plan, timeline)
  await userEvent.click(screen.getByRole('radio', { name: 'Forecast 0–48 h' }))
  return app
}

function setHour(hour: number) {
  act(() => useMapStore.getState().setForecastHour(hour))
}

function play() {
  vi.useFakeTimers()
  fireEvent.click(screen.getByRole('button', { name: 'Play forecast' }))
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('forecast panel', () => {
  it('starts at arrival and loads the timeline once', async () => {
    const { getTimelineRequests } = await openForecast()
    const slider = await screen.findByRole('slider', { name: 'Forecast hour' })
    expect(slider).toHaveAttribute('aria-valuetext', 'Dec 22, 08:00 CST, at departure')

    await userEvent.click(screen.getByRole('radio', { name: 'At arrival' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Forecast 0–48 h' }))
    expect(getTimelineRequests()).toEqual([{ timeline_token: 'token' }])
  })

  it('moves by keyboard and buttons and stays inside 0 to 48 hours', async () => {
    await openForecast()
    const slider = await screen.findByRole('slider')
    act(() => slider.focus())

    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(slider).toHaveAttribute('aria-valuetext', 'Dec 22, 10:00 CST, 2 hours after departure')
    await userEvent.click(screen.getByRole('button', { name: 'Previous hour' }))
    expect(getHour()).toBe(1)

    act(() => slider.focus())
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(getHour()).toBe(48)
    expect(screen.getByRole('button', { name: 'Next hour' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Back to departure' }))
    expect(getHour()).toBe(0)
  })

  it('never changes the trip, the recommendation or the selected route', async () => {
    const { getPlanRequests } = await openForecast()
    const strip = screen.getByRole('region', { name: 'Selected route summary' })
    const before = [strip.textContent, screen.getByLabelText('Recommendation').textContent]
    await screen.findByRole('slider')
    setHour(30)
    expect([strip.textContent, screen.getByLabelText('Recommendation').textContent]).toEqual(before)
    expect(getPlanRequests()).toHaveLength(1)
  })

  it('stops playback at the last hour with weather', async () => {
    await openForecast(() => success(buildTimeline(plan, 30)))
    await screen.findByRole('slider')
    setHour(28)
    play()
    expect(screen.getByRole('button', { name: 'Pause forecast' })).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(getHour()).toBe(30)
    expect(screen.getByRole('button', { name: 'Play forecast' })).toBeVisible()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('pauses in a hidden tab', async () => {
    await openForecast()
    await screen.findByRole('slider')
    play()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    const hour = getHour()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(getHour()).toBe(hour)
  })

  it('stops the timer when the page closes', async () => {
    const { unmount } = await openForecast()
    await screen.findByRole('slider')
    play()
    unmount()
    expect(useMapStore.getState().isPlaying).toBe(false)
    const hour = getHour()
    vi.advanceTimersByTime(5000)
    expect(getHour()).toBe(hour)
  })

  it('shows missing hours and loads them again on request', async () => {
    const timeline = vi
      .fn()
      .mockReturnValueOnce(success(buildTimeline(plan, 20)))
      .mockReturnValue(success(buildTimeline(plan)))
    await openForecast(timeline)
    await screen.findByRole('slider')
    setHour(21)
    expect(screen.getByText('+21 h, no coverage')).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Load missing weather' }))
    expect(await screen.findByText('+21 h')).toBeVisible()
    expect(getHour()).toBe(21)
    expect(screen.queryByRole('button', { name: 'Load missing weather' })).not.toBeInTheDocument()
  })

  it('waits for the time given by the server after too many requests', async () => {
    await openForecast(() =>
      failure(429, { code: 'throttled', details: {} }, { 'retry-after': '30' }),
    )
    expect(await screen.findByText(/Too many forecast requests/)).toBeVisible()
    expect(screen.getByRole('button', { name: /Try again in \d+ s/ })).toBeDisabled()
    expect(screen.getByRole('region', { name: 'Selected route summary' })).toBeVisible()
  })

  it('asks for a new analysis when the forecast expired', async () => {
    await openForecast(() => failure(400, { code: 'expired_timeline_token', details: {} }))
    expect(await screen.findByRole('alert')).toHaveTextContent('has expired')
    expect(screen.queryByRole('button', { name: /Try again/ })).not.toBeInTheDocument()
  })

  it('returns to arrival weather for a new trip', async () => {
    await openForecast()
    await screen.findByRole('slider')
    setHour(12)
    await userEvent.click(screen.getByRole('button', { name: 'Edit trip' }))
    await analyzeRoutes()
    expect(await screen.findByRole('button', { name: 'Edit trip' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'At arrival' })).toBeChecked()
    expect(getHour()).toBe(0)
  })
})

describe('checkpoint weather', () => {
  it('shows the chosen hour next to the arrival weather', async () => {
    await openForecast()
    await screen.findByRole('slider')
    setHour(24)
    const browser = screen.getByRole('region', { name: 'Checkpoints on route 01' })
    await userEvent.click(within(browser).getByRole('button', { name: /List all 3/ }))
    await userEvent.click(within(browser).getByRole('button', { name: /200 mi/ }))

    const details = screen.getByRole('complementary', { name: 'Checkpoint 3, route 01' })
    expect(details).toHaveTextContent('Dec 23, 08:00 CST')
    expect(details).toHaveTextContent('24 mph')
    expect(details).toHaveTextContent('At arrival')
    expect(details).toHaveTextContent('10 mph')
  })
})
