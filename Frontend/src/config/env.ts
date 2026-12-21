import { z } from 'zod/mini'

const environmentSchema = z.object({
  VITE_API_BASE_URL: z._default(
    z
      .string()
      .check(
        z.regex(/^(\/(?!\/)|https?:\/\/[^/])/, 'must be a path such as /api/v1 or an http(s) URL'),
      ),
    '/api/v1',
  ),
  VITE_API_TIMEOUT_MS: z._default(
    z.coerce
      .number('must be a number of milliseconds')
      .check(z.int('must be a whole number of milliseconds'), z.positive('must be greater than 0')),
    15_000,
  ),
})

export interface Environment {
  apiBaseUrl: string
  apiTimeoutMs: number
}

export function parseEnvironment(source: Record<string, unknown>): Environment {
  const result = environmentSchema.safeParse(source)

  if (!result.success) {
    const problems = result.error.issues.map(({ path, message }) => `${path.join('.')} ${message}`)
    throw new Error(`Invalid frontend environment: ${problems.join('; ')}`)
  }

  return {
    apiBaseUrl: result.data.VITE_API_BASE_URL.replace(/\/+$/, ''),
    apiTimeoutMs: result.data.VITE_API_TIMEOUT_MS,
  }
}

export const env = parseEnvironment(import.meta.env)
