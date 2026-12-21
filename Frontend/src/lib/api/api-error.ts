import type { ValidationErrors } from '@/types/api'

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'canceled' | 'unexpected_response'

interface ApiErrorDetails {
  kind: ApiErrorKind
  message: string
  status?: number | null
  code?: string | null
  validationErrors?: ValidationErrors | null
  retryAfterSeconds?: number | null
  requestId?: string | null
  cause?: unknown
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status: number | null
  readonly code: string | null
  readonly validationErrors: ValidationErrors | null
  readonly retryAfterSeconds: number | null
  readonly requestId: string | null

  constructor(details: ApiErrorDetails) {
    super(details.message, { cause: details.cause })
    this.name = 'ApiError'
    this.kind = details.kind
    this.status = details.status ?? null
    this.code = details.code ?? null
    this.validationErrors = details.validationErrors ?? null
    this.retryAfterSeconds = details.retryAfterSeconds ?? null
    this.requestId = details.requestId ?? null
  }
}
