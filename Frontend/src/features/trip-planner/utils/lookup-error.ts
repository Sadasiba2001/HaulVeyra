import { COUNTRIES } from '@/config/countries'
import { ApiError } from '@/lib/api/api-error'

const OUTSIDE_AREA_CODE = 'location_outside_supported_area'

export function isOutsideSupportedArea(error: Error): boolean {
  return error instanceof ApiError && error.code === OUTSIDE_AREA_CODE
}

export function describeLookupError(error: Error): string {
  if (isOutsideSupportedArea(error)) {
    const names = Object.values(COUNTRIES).map(({ nameInText }) => nameInText)
    return `This point is not on land in ${names.join(' or ')}. Choose another point.`
  }
  if (error instanceof ApiError && error.status === 429) {
    const seconds = error.retryAfterSeconds
    return seconds
      ? `Too many searches. Try again in ${seconds} seconds.`
      : 'Too many searches. Wait a moment, then try again.'
  }
  return error.message
}
