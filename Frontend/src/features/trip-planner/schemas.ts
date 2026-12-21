import { z } from 'zod/mini'
import { toIsoWithOffset } from '@/lib/time-zone'
import type { SelectedLocation } from '@/types/location'
import type { CheckpointIntervalMiles, TripPlanRequest } from '@/types/trip-plan'
import { parseCargoWeight } from './utils/cargo-weight'
import { resolveDeparture, type DepartureOccurrence } from './utils/departure'
import { hasValidCoordinates, isSamePlace } from './utils/location'

const CHECKPOINT_INTERVALS = { '10': 10, '25': 25, '50': 50 } as const satisfies Record<
  string,
  CheckpointIntervalMiles
>

const MAXIMUM_CARGO_WEIGHT_LB = 100_000

export type CheckpointIntervalOption = keyof typeof CHECKPOINT_INTERVALS

export const CHECKPOINT_INTERVAL_OPTIONS = [
  '10',
  '25',
  '50',
] as const satisfies readonly CheckpointIntervalOption[]

export interface TripFormValues {
  origin: SelectedLocation | null
  destination: SelectedLocation | null
  departureDate: string
  departureTime: string
  departureOccurrence: DepartureOccurrence | ''
  cargoWeightLb: string
  checkpointIntervalMiles: CheckpointIntervalOption
}

export interface TripSubmission {
  origin: SelectedLocation
  destination: SelectedLocation
  request: TripPlanRequest
}

interface TripFormIssue {
  field: keyof TripFormValues
  message: string
}

export const EMPTY_TRIP_FORM: TripFormValues = {
  origin: null,
  destination: null,
  departureDate: '',
  departureTime: '',
  departureOccurrence: '',
  cargoWeightLb: '',
  checkpointIntervalMiles: '25',
}

function findCargoWeightProblem(text: string): string | null {
  if (!text.trim()) return 'Enter the cargo weight in pounds.'

  const weight = parseCargoWeight(text)
  if (Number.isNaN(weight)) return 'Use numbers only, for example 35,000.'
  if (weight < 0) return 'Cargo weight cannot be negative.'
  if (weight > MAXIMUM_CARGO_WEIGHT_LB) return 'Cargo weight cannot be more than 100,000 lb.'
  return null
}

function isUsableLocation(location: SelectedLocation | null): boolean {
  return location !== null && hasValidCoordinates(location)
}

function selectedLocation(message: string) {
  return z.custom<SelectedLocation | null>(isUsableLocation, message)
}

function readDeparture(values: TripFormValues) {
  const { origin, departureDate, departureTime, departureOccurrence } = values
  if (!origin?.timezone || !departureDate || !departureTime) return null

  return resolveDeparture(
    {
      date: departureDate,
      time: departureTime,
      timeZone: origin.timezone,
      occurrence: departureOccurrence,
    },
    Date.now(),
  )
}

function findCrossFieldIssues(values: TripFormValues): TripFormIssue[] {
  const { origin, destination } = values
  const issues: TripFormIssue[] = []

  if (origin && destination && isSamePlace(origin, destination)) {
    issues.push({
      field: 'destination',
      message: 'Choose a destination that is different from the origin.',
    })
  }
  if (origin && !origin.timezone) {
    issues.push({ field: 'origin', message: 'Choose the time zone of the origin below.' })
  }

  const departure = readDeparture(values)
  if (departure && 'problem' in departure) issues.push(departure.problem)
  return issues
}

function toSubmission(values: TripFormValues): TripSubmission | null {
  const { origin, destination } = values
  const departure = readDeparture(values)
  if (!origin?.timezone || !destination || !departure || 'problem' in departure) return null

  return {
    origin,
    destination,
    request: {
      origin: { latitude: origin.latitude, longitude: origin.longitude },
      destination: { latitude: destination.latitude, longitude: destination.longitude },
      departure_time: toIsoWithOffset(departure.instant, origin.timezone),
      cargo_weight_lb: parseCargoWeight(values.cargoWeightLb),
      checkpoint_interval_miles: CHECKPOINT_INTERVALS[values.checkpointIntervalMiles],
    },
  }
}

const tripFormFields = z.object({
  origin: selectedLocation('Choose an origin from the suggestions.'),
  destination: selectedLocation('Choose a destination from the suggestions.'),
  departureDate: z.string().check(z.minLength(1, 'Choose a departure date.')),
  departureTime: z.string().check(z.minLength(1, 'Enter a departure time.')),
  departureOccurrence: z.enum(['earlier', 'later', '']),
  cargoWeightLb: z.string().check(
    z.check<string>(({ value, issues }) => {
      const message = findCargoWeightProblem(value)
      if (message) issues.push({ code: 'custom', message, input: value })
    }),
  ),
  checkpointIntervalMiles: z.enum(CHECKPOINT_INTERVAL_OPTIONS),
})

export const tripFormSchema = z.pipe(
  tripFormFields.check(
    z.check<TripFormValues>(
      ({ value, issues }) => {
        for (const { field, message } of findCrossFieldIssues(value)) {
          issues.push({ code: 'custom', path: [field], message, input: value[field] })
        }
      },
      { when: () => true },
    ),
  ),
  z.transform((values: TripFormValues, context) => {
    const submission = toSubmission(values)
    if (submission) return submission

    context.issues.push({ code: 'custom', message: 'The trip is incomplete.', input: values })
    return z.NEVER
  }),
)
