import axios, { type AxiosRequestConfig } from 'axios'
import { env } from '@/config/env'
import { createRequestId, REQUEST_ID_HEADER } from './request-id'
import { isSuccessBody } from './response-body'
import { fromResponse, toApiError } from './to-api-error'

export const httpClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: env.apiTimeoutMs,
  headers: { Accept: 'application/json' },
})

httpClient.interceptors.request.use((config) => {
  config.headers.set(REQUEST_ID_HEADER, createRequestId())
  return config
})

export async function requestData<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const response = await httpClient.request<unknown>(config)
    if (!isSuccessBody<T>(response.data)) throw fromResponse(response)
    return response.data.data
  } catch (error) {
    throw toApiError(error)
  }
}
