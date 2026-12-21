import type { TimelineHour } from '@/types/weather-timeline'

export function findLastAvailableHour(hours: TimelineHour[]): number {
  return hours.findLast(({ coverage_percent }) => coverage_percent > 0)?.offset_hours ?? 0
}

export function describeOffset(hour: number): string {
  return hour === 0 ? 'at departure' : `${hour} ${hour === 1 ? 'hour' : 'hours'} after departure`
}
