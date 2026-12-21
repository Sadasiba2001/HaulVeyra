import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/api-error'
import { createQueryClient, shouldRetryQuery } from '../query-client'

describe('query client', () => {
  it('retries a temporary failure once', () => {
    const error = new ApiError({ kind: 'network', message: 'offline' })

    expect(shouldRetryQuery(0, error)).toBe(true)
    expect(shouldRetryQuery(1, error)).toBe(false)
  })

  it.each([400, 404, 429])('does not retry status %i', (status) => {
    expect(shouldRetryQuery(0, new ApiError({ kind: 'http', message: 'failed', status }))).toBe(
      false,
    )
  })

  it('never retries mutations such as trip planning', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false)
  })
})
