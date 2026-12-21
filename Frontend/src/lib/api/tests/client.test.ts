import { AxiosError } from 'axios'
import { describe, expect, it } from 'vitest'
import { healthyBody, mockHttp } from '@/test/mock-http'
import { ApiError } from '../api-error'
import { requestData } from '../client'

async function captureError(signal?: AbortSignal): Promise<ApiError> {
  const error: unknown = await requestData({ url: '/health/', signal }).catch((e: unknown) => e)
  if (!(error instanceof ApiError)) throw new Error('Expected an ApiError')
  return error
}

describe('requestData', () => {
  it('returns the data and sends a request ID the backend accepts', async () => {
    const adapter = mockHttp(() => ({ body: healthyBody }))

    await expect(requestData({ url: '/health/' })).resolves.toEqual(healthyBody.data)

    const config = adapter.mock.calls[0]?.[0]
    expect(config?.baseURL).toBe('/api/v1')
    expect(config?.headers.get('X-Request-ID')).toMatch(/^[A-Za-z0-9._-]{8,64}$/)
  })

  it('exposes the error code and request ID', async () => {
    mockHttp(() => ({
      status: 404,
      body: { success: false, message: 'No route', errors: { code: 'route_not_found' } },
      headers: { 'x-request-id': 'request-123' },
    }))

    expect(await captureError()).toMatchObject({
      kind: 'http',
      status: 404,
      code: 'route_not_found',
      message: 'No route',
      requestId: 'request-123',
      validationErrors: null,
    })
  })

  it('keeps nested validation errors', async () => {
    const errors = { origin: { latitude: ['This field is required.'] } }
    mockHttp(() => ({
      status: 400,
      body: { success: false, message: 'Validation failed', errors },
    }))

    expect(await captureError()).toMatchObject({ code: null, validationErrors: errors })
  })

  it('reads Retry-After from a 429 response', async () => {
    mockHttp(() => ({
      status: 429,
      body: { success: false, message: 'Throttled', errors: { code: 'throttled' } },
      headers: { 'retry-after': '45' },
    }))

    expect(await captureError()).toMatchObject({
      status: 429,
      code: 'throttled',
      retryAfterSeconds: 45,
    })
  })

  it.each([
    ['an HTML error page', { status: 502, body: '<html></html>' }],
    ['a successful response without the envelope', { status: 200, body: { status: 'ok' } }],
  ])('reports %s as an unexpected response', async (_, response) => {
    mockHttp(() => response)

    expect(await captureError()).toMatchObject({
      kind: 'unexpected_response',
      status: response.status,
    })
  })

  it.each([
    ['ERR_NETWORK', 'network'],
    ['ECONNABORTED', 'timeout'],
  ])('reports %s as a %s error with the sent request ID', async (code, kind) => {
    mockHttp((config) => {
      throw new AxiosError('failed', code, config)
    })

    const error = await captureError()

    expect(error.kind).toBe(kind)
    expect(error.requestId).toMatch(/^[0-9a-f]{32}$/)
  })

  it('reports a canceled request', async () => {
    mockHttp(() => ({ body: healthyBody }))

    expect((await captureError(AbortSignal.abort())).kind).toBe('canceled')
  })
})
