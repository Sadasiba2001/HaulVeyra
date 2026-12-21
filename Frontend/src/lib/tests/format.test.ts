import { describe, expect, it } from 'vitest'
import { formatAddress, formatDuration, formatZonedTime } from '../format'

describe('formatting', () => {
  it('shows an arrival in the destination zone with its date', () => {
    expect(formatZonedTime('2026-12-23T00:30:00-06:00', 'America/Denver')).toEqual({
      date: 'Dec 22',
      time: '23:30',
      zone: 'MST',
    })
  })

  it('names the India time zone', () => {
    expect(formatZonedTime('2026-12-22T02:30:00Z', 'Asia/Kolkata')).toEqual({
      date: 'Dec 22',
      time: '08:00',
      zone: 'IST',
    })
  })

  it('writes midnight as 00:00', () => {
    expect(formatZonedTime('2026-12-23T06:00:00Z', 'America/Chicago').time).toBe('00:00')
  })

  it.each([
    [3599, '1h 00m'],
    [2700, '45m'],
    [54_180, '15h 03m'],
  ])('formats %i seconds as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text)
  })

  it('shortens addresses in supported countries', () => {
    expect(formatAddress('Chicago, IL, United States of America')).toBe('Chicago, IL')
    expect(formatAddress('Puri, Odisha, India')).toBe('Puri, Odisha')
    expect(formatAddress('Chicago, IL')).toBe('Chicago, IL')
  })
})
