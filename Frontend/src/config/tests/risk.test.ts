import { describe, expect, it } from 'vitest'
import { RISK_DEFINITIONS, RISK_LEVELS } from '../risk'
import { RISK_SHAPES } from '../risk-shapes'

const definitions = Object.values(RISK_DEFINITIONS)

describe('risk configuration', () => {
  it('lists every defined level once', () => {
    expect([...RISK_LEVELS].sort()).toEqual(Object.keys(RISK_DEFINITIONS).sort())
  })

  it.each(['label', 'colorClassName', 'colorToken'] as const)(
    'gives each level its own %s',
    (key) => {
      expect(new Set(definitions.map((definition) => definition[key])).size).toBe(
        definitions.length,
      )
    },
  )

  it('gives each level its own shape', () => {
    const shapes = Object.values(RISK_SHAPES).map(({ body, detail }) => `${body}${detail}`)
    expect(new Set(shapes).size).toBe(definitions.length)
  })
})
