import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RISK_DEFINITIONS, RISK_LEVELS } from '@/config/risk'
import { RiskBadge } from '../risk-badge'
import { RiskLegend } from '../risk-legend'

describe('risk display', () => {
  it.each(RISK_LEVELS)('shows a label and a colored symbol for %s', (level) => {
    const { container } = render(<RiskBadge level={level} />)
    const { label, colorClassName } = RISK_DEFINITIONS[level]

    expect(screen.getByText(label)).toBeVisible()
    expect(container.querySelector('svg')).toHaveClass(colorClassName)
  })

  it('lists all levels in order of severity', () => {
    render(<RiskLegend />)
    const items = within(screen.getByRole('list', { name: 'Weather risk levels' })).getAllByRole(
      'listitem',
    )

    expect(items.map((item) => item.textContent)).toEqual([
      'Low',
      'Moderate',
      'High',
      'Severe',
      'No Travel',
      'Unknown',
    ])
  })
})
