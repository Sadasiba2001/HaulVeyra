import { z } from 'zod'

const environmentSchema = z.object({
  VITE_API_BASE_URL: z
    .string()
    .regex(/^(\/(?!\/)|https?:\/\/[^/])/, 'must be a path such as /api/v1 or an http(s) URL')
    .default('/api/v1')
    .transform((url) => url.replace(/\/+$/, '')),
  VITE_API_TIMEOUT_MS: z.coerce
    .number('must be a number of milliseconds')
    .int('must be a whole number of milliseconds')
    .positive('must be greater than 0')
    .default(15_000),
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
    apiBaseUrl: result.data.VITE_API_BASE_URL,
    apiTimeoutMs: result.data.VITE_API_TIMEOUT_MS,
  }
}

export const env = parseEnvironment(import.meta.env)
