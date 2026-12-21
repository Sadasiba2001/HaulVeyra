import { AxiosError, CanceledError, type InternalAxiosRequestConfig } from 'axios'
import { vi } from 'vitest'
import { httpClient } from '@/lib/api/client'

interface MockResponse {
  status?: number
  body?: unknown
  headers?: Record<string, string>
}

type Responder = (config: InternalAxiosRequestConfig) => MockResponse | Promise<MockResponse>

function rejectWhenAborted(config: InternalAxiosRequestConfig): Promise<never> {
  return new Promise((_, reject) => {
    config.signal?.addEventListener?.('abort', () => reject(new CanceledError()))
  })
}

export function mockHttp(responder: Responder) {
  const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
    const {
      status = 200,
      body,
      headers = {},
    } = await Promise.race([responder(config), rejectWhenAborted(config)])
    const response = { data: body, status, statusText: '', headers, config }

    if (status >= 400) {
      throw new AxiosError('Request failed', undefined, config, undefined, response)
    }
    return response
  })

  httpClient.defaults.adapter = adapter
  return adapter
}

export const healthyBody = {
  success: true,
  message: 'Service is healthy',
  data: { status: 'healthy', service: 'HaulVeyra' },
}
