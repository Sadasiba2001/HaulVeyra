export const REQUEST_ID_HEADER = 'X-Request-ID'

const REQUEST_ID_BYTES = 16

export function createRequestId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(REQUEST_ID_BYTES))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
