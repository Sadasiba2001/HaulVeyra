import type { ApiErrorBody, ApiSuccessBody } from '@/types/api'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isSuccessBody<T>(body: unknown): body is ApiSuccessBody<T> {
  return isRecord(body) && body.success === true && 'data' in body
}

export function isErrorBody(body: unknown): body is ApiErrorBody {
  return (
    isRecord(body) &&
    body.success === false &&
    typeof body.message === 'string' &&
    isRecord(body.errors)
  )
}

export function hasErrorCode(errors: ApiErrorBody['errors']): errors is { code: string } {
  return typeof errors.code === 'string'
}
