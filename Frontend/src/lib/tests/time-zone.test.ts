import { describe, expect, it } from 'vitest'
import {
  isSupportedTimeZone,
  listLocalDates,
  resolveLocalTime,
  toIsoWithOffset,
} from '../time-zone'

function toIso(date: string, time: string, timeZone: string): string {
  const resolution = resolveLocalTime(date, time, timeZone)
  if (resolution.status !== 'resolved') throw new Error(resolution.status)
  return toIsoWithOffset(resolution.instant, timeZone)
}

describe('resolveLocalTime', () => {
  it('uses the given zone although the browser is in India', () => {
    expect(new Date('2026-12-22T00:00:00Z').getTimezoneOffset()).toBe(-330)
    expect(toIso('2026-12-22', '08:00', 'America/Chicago')).toBe('2026-12-22T08:00:00-06:00')
  })

  it.each([
    ['America/New_York', '-05:00'],
    ['America/Los_Angeles', '-08:00'],
    ['Pacific/Honolulu', '-10:00'],
    ['Asia/Kolkata', '+05:30'],
  ])('writes the offset of %s', (timeZone, offset) => {
    expect(toIso('2026-12-22', '08:00', timeZone)).toBe(`2026-12-22T08:00:00${offset}`)
  })

  it('follows daylight saving time, except in Arizona', () => {
    expect(toIso('2026-07-01', '08:00', 'America/Denver')).toContain('-06:00')
    expect(toIso('2026-07-01', '08:00', 'America/Phoenix')).toContain('-07:00')
  })

  it.each([
    ['2026-03-08', '01:59', '-06:00'],
    ['2026-03-08', '03:00', '-05:00'],
    ['2026-11-01', '00:59', '-05:00'],
    ['2026-11-01', '02:00', '-06:00'],
  ])('resolves %s %s next to a clock change', (date, time, offset) => {
    expect(toIso(date, time, 'America/Chicago')).toBe(`${date}T${time}:00${offset}`)
  })

  it('reports a time that is skipped when clocks go forward', () => {
    expect(resolveLocalTime('2026-03-08', '02:30', 'America/Chicago')).toEqual({
      status: 'nonexistent',
    })
  })

  it('returns both instants of a time that happens twice', () => {
    expect(resolveLocalTime('2026-11-01', '01:30', 'America/Chicago')).toEqual({
      status: 'ambiguous',
      earlier: new Date('2026-11-01T06:30:00Z'),
      later: new Date('2026-11-01T07:30:00Z'),
    })
  })

  it.each([
    ['', '08:00', 'America/Chicago'],
    ['2026-12-22', '', 'America/Chicago'],
    ['2026-13-40', '08:00', 'America/Chicago'],
    ['2026-12-22', '08:00', 'Not/AZone'],
  ])('rejects invalid input "%s" "%s" "%s"', (date, time, timeZone) => {
    expect(resolveLocalTime(date, time, timeZone)).toEqual({ status: 'invalid' })
  })
})

describe('zone helpers', () => {
  it('recognizes supported zones', () => {
    expect(isSupportedTimeZone('America/Chicago')).toBe(true)
    expect(isSupportedTimeZone('Not/AZone')).toBe(false)
  })

  it('lists dates from today in the given zone', () => {
    const lateEveningInHonolulu = new Date('2026-12-22T09:00:00Z')
    expect(listLocalDates(lateEveningInHonolulu, 10, 'Pacific/Honolulu')).toEqual(
      expect.arrayContaining(['2026-12-21', '2026-12-31']),
    )
    expect(listLocalDates(lateEveningInHonolulu, 10, 'Pacific/Honolulu')).toHaveLength(11)
  })
})
