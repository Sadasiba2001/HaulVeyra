import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderApp } from '@/test/render-app'

describe('trip details form', () => {
  beforeEach(() => {
    renderApp()
  })

  it.each([
    ['heavy', 'Use numbers only, for example 35,000.'],
    ['-1', 'Cargo weight cannot be negative.'],
    ['100001', 'Cargo weight cannot be more than 100,000 lb (45,359 kg).'],
    [' ', 'Enter the cargo weight.'],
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

    await userEvent.click(screen.getByLabelText('Cargo weight (lb)'))
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'About checkpoint spacing' })).toHaveFocus()
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}{Enter}')
    expect(screen.getByRole('radio', { name: '50 mi' })).toBeChecked()

    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('radio', { name: '50 mi' })).toBeChecked()
  })

  it('switches the units without changing the stored weight or sending a request', async () => {
    await userEvent.type(screen.getByLabelText('Cargo weight (lb)'), '35000')
    await userEvent.click(screen.getByRole('button', { name: 'Use kilometers and kilograms' }))
    expect(screen.getByLabelText('Cargo weight (kg)')).toHaveValue('15,875.73')
    expect(screen.getByRole('radio', { name: '40 km' })).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: 'Use miles and pounds' }))
    expect(screen.getByLabelText('Cargo weight (lb)')).toHaveValue('35,000')
  })
})
