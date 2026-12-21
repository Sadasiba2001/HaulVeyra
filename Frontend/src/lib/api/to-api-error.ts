import axios, { type AxiosError, type AxiosResponse } from 'axios'
import { ApiError } from './api-error'
import { REQUEST_ID_HEADER } from './request-id'
import { hasErrorCode, isErrorBody } from './response-body'

const TIMEOUT_CODES = new Set(['ECONNABORTED', 'ETIMEDOUT'])

const MESSAGES = {
  network: 'The planning service cannot be reached. Check your connection and try again.',
  timeout: 'The planning service took too long to respond. Try again.',
  canceled: 'The request was canceled.',
  unexpected_response: 'The planning service sent an unexpected response. Try again.',
} as const

function readHeader(response: AxiosResponse, name: string): string | null {
  const value: unknown = response.headers[name.toLowerCase()]
  return typeof value === 'string' ? value : null
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null

  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, seconds)

  const retryAt = Date.parse(value)
  return Number.isNaN(retryAt) ? null : Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
}

export function fromResponse(response: AxiosResponse<unknown>, cause?: unknown): ApiError {
  const body = response.data
  const context = {
    status: response.status,
    retryAfterSeconds: parseRetryAfter(readHeader(response, 'Retry-After')),
    requestId: readHeader(response, REQUEST_ID_HEADER),
    cause,
  }

  if (!isErrorBody(body)) {
    return new ApiError({
      ...context,
      kind: 'unexpected_response',
      message: MESSAGES.unexpected_response,
    })
  }

  return new ApiError({
    ...context,
    kind: 'http',
    message: body.message,
    ...(hasErrorCode(body.errors) ? { code: body.errors.code } : { validationErrors: body.errors }),
  })
}

function fromMissingResponse(error: AxiosError): ApiError {
  const kind = TIMEOUT_CODES.has(error.code ?? '') ? 'timeout' : 'network'
  const sentRequestId = error.config?.headers.get(REQUEST_ID_HEADER)

  return new ApiError({
    kind,
    message: MESSAGES[kind],
    requestId: typeof sentRequestId === 'string' ? sentRequestId : null,
    cause: error,
  })
}

export function toApiError(error: unknown): unknown {
  if (axios.isCancel(error)) {
    return new ApiError({ kind: 'canceled', message: MESSAGES.canceled, cause: error })
  }
  if (!axios.isAxiosError<unknown>(error)) return error
  return error.response ? fromResponse(error.response, error) : fromMissingResponse(error)
}
