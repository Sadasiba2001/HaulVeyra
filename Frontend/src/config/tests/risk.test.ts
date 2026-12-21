import { describe, expect, it } from 'vitest'
import { RISK_DEFINITIONS, RISK_LEVELS } from '../risk'

const definitions = Object.values(RISK_DEFINITIONS)

describe('risk configuration', () => {
  it('lists every defined level once', () => {
    expect([...RISK_LEVELS].sort()).toEqual(Object.keys(RISK_DEFINITIONS).sort())
  })

  it.each(['label', 'colorClassName', 'Symbol'] as const)('gives each level its own %s', (key) => {
    expect(new Set(definitions.map((definition) => definition[key])).size).toBe(definitions.length)
  })
})
