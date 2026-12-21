import { ApiError } from '@/lib/api/api-error'
import type { ValidationErrors } from '@/types/api'
import type { TripFormValues } from '../schemas'

const FORM_FIELDS = new Map<string, keyof TripFormValues>([
  ['origin', 'origin'],
  ['destination', 'destination'],
  ['departure_time', 'departureTime'],
  ['cargo_weight_lb', 'cargoWeightLb'],
  ['checkpoint_interval_miles', 'checkpointIntervalMiles'],
])

const PROVIDER_FAILURE = {
  title: 'Routing or weather data is unavailable',
  message: 'Your trip details are kept. Wait a moment, then analyze the routes again.',
}

const PROBLEMS_BY_STATUS = new Map([
  [429, { title: 'Too many requests', message: 'Wait a moment before you analyze again.' }],
  [502, PROVIDER_FAILURE],
  [503, PROVIDER_FAILURE],
  [504, PROVIDER_FAILURE],
])

const ADVICE_BY_CODE = new Map([
  ['route_not_found', 'Try a different origin or destination.'],
  ['location_not_routable', 'Move the marker closer to a main road, or choose a nearby address.'],
  ['outside_supported_area', 'Choose locations that can be connected inside one country.'],
])

export interface FieldProblem {
  field: keyof TripFormValues
  message: string
}

export interface PlanningProblem {
  title: string
  message: string
  requestId: string | null
}

function findFirstMessage(errors: string[] | ValidationErrors): string | undefined {
  if (Array.isArray(errors)) return errors[0]
  for (const nested of Object.values(errors)) {
    const message = findFirstMessage(nested)
    if (message) return message
  }
}

export function getFieldProblems(error: ApiError): FieldProblem[] {
  return Object.entries(error.validationErrors ?? {}).flatMap(([name, errors]) => {
    const field = FORM_FIELDS.get(name)
    const message = findFirstMessage(errors)
    return field && message ? [{ field, message }] : []
  })
}

function describeValidation(errors: ValidationErrors): string {
  const unmappedMessages = Object.entries(errors).flatMap(([name, nested]) =>
    FORM_FIELDS.has(name) ? [] : (findFirstMessage(nested) ?? []),
  )
  return unmappedMessages.join(' ') || 'Correct the highlighted fields, then analyze again.'
}

export function describePlanningError(error: Error): PlanningProblem {
  if (!(error instanceof ApiError)) {
    return { title: 'The routes could not be analyzed', message: 'Try again.', requestId: null }
  }
  if (error.validationErrors) {
    return {
      title: 'Check the trip details',
      message: describeValidation(error.validationErrors),
      requestId: null,
    }
  }

  const knownProblem = PROBLEMS_BY_STATUS.get(error.status ?? 0)
  if (knownProblem) return { ...knownProblem, requestId: error.requestId }

  const advice = ADVICE_BY_CODE.get(error.code ?? '')
  return {
    title: 'The routes could not be analyzed',
    message: advice ? `${error.message.replace(/\.?$/, '.')} ${advice}` : error.message,
    requestId: advice ? null : error.requestId,
  }
}
