import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chicago, denver } from '@/test/trip-fixtures'
import { EMPTY_TRIP_FORM, tripFormSchema, type TripFormValues } from '../schemas'
import { formatCargoWeight } from '../utils/cargo-weight'
import { toSelectedLocation } from '../utils/location'

const validTrip: TripFormValues = {
  origin: toSelectedLocation(chicago),
  destination: toSelectedLocation(denver),
  departureDate: '2026-12-22',
  departureTime: '08:00',
  departureOccurrence: '',
  cargoWeightLb: '35,000',
  checkpointIntervalMiles: '25',
}

function setNow(now: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) })
}

function getErrors(changes: Partial<TripFormValues>): Record<string, string> {
  const result = tripFormSchema.safeParse({ ...validTrip, ...changes })
  if (result.success) return {}
  return Object.fromEntries(
    result.error.issues
      .filter(({ path }) => path.length > 0)
      .map(({ path, message }) => [path.join('.'), message]),
  )
}

function getDepartureTime(changes: Partial<TripFormValues>): string {
  return tripFormSchema.parse({ ...validTrip, ...changes }).request.departure_time
}

describe('tripFormSchema', () => {
  beforeEach(() => {
    setNow('2026-12-21T12:00:00Z')
    return () => vi.useRealTimers()
  })

  it('creates the exact backend request', () => {
    expect(tripFormSchema.parse(validTrip).request).toEqual({
      origin: { latitude: 41.87556, longitude: -87.62442 },
      destination: { latitude: 39.73924, longitude: -104.98486 },
      departure_time: '2026-12-22T08:00:00-06:00',
      cargo_weight_lb: 35_000,
      checkpoint_interval_miles: 25,
    })
  })

  it('explains every missing field at once', () => {
    expect(getErrors(EMPTY_TRIP_FORM)).toEqual({
      origin: 'Choose an origin from the suggestions or the map.',
      destination: 'Choose a destination from the suggestions or the map.',
      departureDate: 'Choose a departure date.',
      departureTime: 'Enter a departure time.',
      cargoWeightLb: 'Enter the cargo weight.',
    })
  })

  it('rejects coordinates outside the valid range', () => {
    expect(getErrors({ origin: toSelectedLocation({ ...chicago, latitude: 91 }) })).toHaveProperty(
      'origin',
    )
    expect(
      getErrors({ destination: toSelectedLocation({ ...denver, longitude: NaN }) }),
    ).toHaveProperty('destination')
  })

  it('rejects identical places together with other field errors', () => {
    const samePlace = toSelectedLocation({ ...chicago, latitude: chicago.latitude + 0.000001 })
    expect(getErrors({ destination: samePlace, cargoWeightLb: '' })).toEqual({
      destination: 'Choose a destination that is different from the origin.',
      cargoWeightLb: 'Enter the cargo weight.',
    })
  })

  it.each(['0', '100000', '100,000', ' 1234.5 '])('accepts the cargo weight "%s"', (text) => {
    expect(getErrors({ cargoWeightLb: text })).toEqual({})
  })

  it.each([
    ['heavy', 'Use numbers only, for example 35,000.'],
    ['1,00', 'Use numbers only, for example 35,000.'],
    ['1e4', 'Use numbers only, for example 35,000.'],
    ['-1', 'Cargo weight cannot be negative.'],
    ['100000.5', 'Cargo weight cannot be more than 100,000 lb (45,359 kg).'],
  ])('rejects the cargo weight "%s"', (text, message) => {
    expect(getErrors({ cargoWeightLb: text })).toEqual({ cargoWeightLb: message })
  })

  it('formats the cargo weight for display', () => {
    expect(formatCargoWeight('35000', 'imperial')).toBe('35,000')
    expect(formatCargoWeight('1234.5678', 'imperial')).toBe('1,234.57')
    expect(formatCargoWeight('heavy', 'imperial')).toBe('heavy')
  })

  it.each(['10', '25', '50'] as const)('accepts a %s mile interval', (interval) => {
    expect(getErrors({ checkpointIntervalMiles: interval })).toEqual({})
  })

  it('rejects an unsupported interval', () => {
    expect(getErrors({ checkpointIntervalMiles: '30' as '25' })).toHaveProperty(
      'checkpointIntervalMiles',
    )
  })

  it('needs an origin time zone', () => {
    const origin = toSelectedLocation({ ...chicago, timezone: null })
    expect(getErrors({ origin })).toEqual({ origin: 'Choose the time zone of the origin below.' })
  })

  it('rejects past times and times after 10 days', () => {
    expect(getErrors({ departureDate: '2026-12-21', departureTime: '05:59' })).toHaveProperty(
      'departureTime',
      'This time has already passed at the origin. Choose a later time.',
    )
    expect(getErrors({ departureDate: '2026-12-21', departureTime: '06:00' })).toEqual({})
    expect(getErrors({ departureDate: '2026-12-31', departureTime: '06:00' })).toEqual({})
    expect(getErrors({ departureDate: '2026-12-31', departureTime: '06:01' })).toHaveProperty(
      'departureTime',
      'Choose a departure within the next 10 days.',
    )
  })

  it('rejects a time that is skipped in spring', () => {
    setNow('2026-03-05T12:00:00Z')
    expect(getErrors({ departureDate: '2026-03-08', departureTime: '02:30' })).toHaveProperty(
      'departureTime',
      'Clocks go forward on this date, so this time does not exist. Choose another.',
    )
  })

  it('asks which time is meant when it happens twice', () => {
    setNow('2026-10-28T12:00:00Z')
    const repeatedTime = { departureDate: '2026-11-01', departureTime: '01:30' }

    expect(getErrors(repeatedTime)).toHaveProperty('departureOccurrence')
    expect(getDepartureTime({ ...repeatedTime, departureOccurrence: 'earlier' })).toBe(
      '2026-11-01T01:30:00-05:00',
    )
    expect(getDepartureTime({ ...repeatedTime, departureOccurrence: 'later' })).toBe(
      '2026-11-01T01:30:00-06:00',
    )
  })
})
