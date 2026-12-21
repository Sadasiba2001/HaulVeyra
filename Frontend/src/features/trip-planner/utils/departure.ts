import { resolveLocalTime, type LocalTimeResolution } from '@/lib/time-zone'

const MINUTE_MS = 60_000
export const PLANNING_WINDOW_DAYS = 10
const PLANNING_WINDOW_MS = PLANNING_WINDOW_DAYS * 24 * 60 * MINUTE_MS

export type DepartureOccurrence = 'earlier' | 'later'

export interface DepartureInput {
  date: string
  time: string
  timeZone: string
  occurrence: DepartureOccurrence | ''
}

interface DepartureProblem {
  field: 'departureTime' | 'departureOccurrence'
  message: string
}

export type DepartureResult = { instant: Date } | { problem: DepartureProblem }

function selectInstant(
  resolution: LocalTimeResolution,
  occurrence: DepartureOccurrence | '',
): DepartureResult {
  switch (resolution.status) {
    case 'resolved':
      return { instant: resolution.instant }
    case 'ambiguous':
      return occurrence
        ? { instant: resolution[occurrence] }
        : {
            problem: {
              field: 'departureOccurrence',
              message: 'Clocks go back on this date, so this time happens twice. Choose one.',
            },
          }
    case 'nonexistent':
      return {
        problem: {
          field: 'departureTime',
          message: 'Clocks go forward on this date, so this time does not exist. Choose another.',
        },
      }
    case 'invalid':
      return { problem: { field: 'departureTime', message: 'Enter a valid departure time.' } }
  }
}

export function resolveDeparture(input: DepartureInput, now: number): DepartureResult {
  const result = selectInstant(
    resolveLocalTime(input.date, input.time, input.timeZone),
    input.occurrence,
  )
  if ('problem' in result) return result

  const departure = result.instant.getTime()
  const currentMinute = Math.floor(now / MINUTE_MS) * MINUTE_MS
  if (departure < currentMinute) {
    return {
      problem: {
        field: 'departureTime',
        message: 'This time has already passed at the origin. Choose a later time.',
      },
    }
  }
  if (departure > now + PLANNING_WINDOW_MS) {
    return {
      problem: {
        field: 'departureTime',
        message: `Choose a departure within the next ${PLANNING_WINDOW_DAYS} days.`,
      },
    }
  }
  return result
}
