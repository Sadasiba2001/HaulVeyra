import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { TripPanel } from '../components/trip-panel'
import { TripSettingsProvider } from '../components/trip-settings-provider'
import { tripSettingsSchema } from '../schemas'

describe('tripSettingsSchema', () => {
  it('converts the entered text to numbers', () => {
    expect(
      tripSettingsSchema.parse({ cargoWeightLb: ' 35,000 ', checkpointIntervalMiles: '10' }),
    ).toEqual({ cargoWeightLb: 35_000, checkpointIntervalMiles: 10 })
  })
})

describe('TripPanel', () => {
  beforeEach(() => {
    render(<TripPanel />, { wrapper: TripSettingsProvider })
  })

  it.each([
    ['heavy', 'Use numbers only, for example 35,000.'],
    ['-1', 'Cargo weight cannot be negative.'],
    ['100001', 'Cargo weight cannot be more than 100,000 lb.'],
    [' ', 'Enter the cargo weight in pounds.'],
  ])('explains the invalid cargo weight "%s"', async (value, message) => {
    const input = screen.getByRole('textbox', { name: 'Cargo weight (lb)' })
    await userEvent.type(input, value)
    await userEvent.tab()

    expect(await screen.findByText(message)).toBeVisible()
    expect(input).toBeInvalid()
    expect(input).toHaveAccessibleDescription(message)
  })

  it('starts at 25 miles and changes the spacing with the arrow keys', async () => {
    expect(screen.getByRole('radio', { name: '25 mi' })).toBeChecked()

    await userEvent.tab()
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}{Enter}')
    expect(screen.getByRole('radio', { name: '50 mi' })).toBeChecked()

    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('radio', { name: '50 mi' })).toBeChecked()
  })
})
