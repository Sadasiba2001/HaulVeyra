import { describe, expect, it } from 'vitest'
import { parseEnvironment } from '../env'

describe('parseEnvironment', () => {
  it('uses same-origin defaults when nothing is configured', () => {
    expect(parseEnvironment({})).toEqual({ apiBaseUrl: '/api/v1', apiTimeoutMs: 15_000 })
  })

  it('accepts a separate API domain and removes the trailing slash', () => {
    const environment = parseEnvironment({
      VITE_API_BASE_URL: 'https://api.example.com/api/v1/',
      VITE_API_TIMEOUT_MS: '20000',
    })

    expect(environment).toEqual({
      apiBaseUrl: 'https://api.example.com/api/v1',
      apiTimeoutMs: 20_000,
    })
  })

  it.each(['api/v1', 'ftp://example.com', '//example.com', ''])(
    'rejects the base URL "%s"',
    (url) => {
      expect(() => parseEnvironment({ VITE_API_BASE_URL: url })).toThrow(/VITE_API_BASE_URL/)
    },
  )

  it.each(['soon', '0', '-5', '1.5'])('rejects the timeout "%s"', (timeout) => {
    expect(() => parseEnvironment({ VITE_API_TIMEOUT_MS: timeout })).toThrow(/VITE_API_TIMEOUT_MS/)
  })
})
