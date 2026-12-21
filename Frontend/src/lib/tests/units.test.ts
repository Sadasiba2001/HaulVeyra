import { describe, expect, it } from 'vitest'
import {
  formatMeters,
  formatQuantity,
  formatScaleTick,
  fromCanonical,
  localizeUnits,
  toCanonical,
} from '../units'

describe('units', () => {
  it.each([
    [2.46, 'distance', '2.5 mi', '4 km'],
    [1003.6, 'distance', '1,004 mi', '1,615 km'],
    [0, 'distance', '0 mi', '0 km'],
    [35_000, 'weight', '35,000 lb', '15,875.7 kg'],
    [30, 'speed', '30 mph', '48 km/h'],
    [0.12, 'rain', '0.12 in/hr', '3 mm/hr'],
    [0.5, 'snow', '0.5 in/hr', '1.3 cm/hr'],
  ] as const)('formats %f as a %s', (value, quantity, imperial, metric) => {
    expect(formatQuantity(value, quantity, 'imperial')).toBe(imperial)
    expect(formatQuantity(value, quantity, 'metric')).toBe(metric)
  })

  it('returns the same value after repeated conversions', () => {
    let pounds = 35_000
    for (let index = 0; index < 100; index += 1) {
      pounds = toCanonical(fromCanonical(pounds, 'weight', 'metric'), 'weight', 'metric')
    }
    expect(pounds).toBeCloseTo(35_000, 6)
  })

  it('converts scale ticks without a unit', () => {
    expect(formatScaleTick(0.1, 'rain', 'imperial')).toBe('0.1')
    expect(formatScaleTick(0.1, 'rain', 'metric')).toBe('2.5')
  })

  it('shows short lengths in feet or meters', () => {
    expect(formatMeters(25, 'imperial')).toBe('82 ft')
    expect(formatMeters(25, 'metric')).toBe('25 m')
    expect(formatMeters(10_000, 'imperial')).toBe('6.2 mi')
    expect(formatMeters(10_000, 'metric')).toBe('10 km')
  })

  it.each([
    ['Wind of 30 mph with cargo over 30,000 lb.', 'Wind of 48.3 km/h with cargo over 13,607.8 kg.'],
    ['Rain of 0.2 in/hr.', 'Rain of 5.1 mm/hr.'],
    ['Snowfall of 0.5 in/hr.', 'Snowfall of 1.3 cm/hr.'],
    ['12.5 miles compared with 40 miles on route 2.', '20.1 km compared with 64.4 km on route 2.'],
  ])('converts the measurements in "%s"', (text, metric) => {
    expect(localizeUnits(text, 'metric')).toBe(metric)
    expect(localizeUnits(text, 'imperial')).toBe(text)
  })
})
