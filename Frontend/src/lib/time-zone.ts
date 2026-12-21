import { tzOffset } from '@date-fns/tz'

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

export type LocalTimeResolution =
  | { status: 'resolved'; instant: Date }
  | { status: 'ambiguous'; earlier: Date; later: Date }
  | { status: 'nonexistent' }
  | { status: 'invalid' }

export function isSupportedTimeZone(timeZone: string): boolean {
  return !Number.isNaN(tzOffset(timeZone, new Date(0)))
}

export function resolveLocalTime(
  date: string,
  time: string,
  timeZone: string,
): LocalTimeResolution {
  const wallClockMs = Date.parse(`${date}T${time.slice(0, 5)}:00Z`)
  if (Number.isNaN(wallClockMs) || !isSupportedTimeZone(timeZone)) return { status: 'invalid' }

  const nearbyOffsets = [wallClockMs - DAY_MS, wallClockMs + DAY_MS].map((ms) =>
    tzOffset(timeZone, new Date(ms)),
  )
  const [earlier, later] = [...new Set(nearbyOffsets)]
    .map((offset) => ({ offset, instant: new Date(wallClockMs - offset * MINUTE_MS) }))
    .filter(({ offset, instant }) => tzOffset(timeZone, instant) === offset)
    .map(({ instant }) => instant)
    .sort((first, second) => first.getTime() - second.getTime())

  if (!earlier) return { status: 'nonexistent' }
  return later ? { status: 'ambiguous', earlier, later } : { status: 'resolved', instant: earlier }
}

function toWallClockIso(instant: Date, timeZone: string): string {
  return new Date(instant.getTime() + tzOffset(timeZone, instant) * MINUTE_MS).toISOString()
}

export function toIsoWithOffset(instant: Date, timeZone: string): string {
  const offset = tzOffset(timeZone, instant)
  const hours = String(Math.trunc(Math.abs(offset) / 60)).padStart(2, '0')
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0')
  return `${toWallClockIso(instant, timeZone).slice(0, 19)}${offset < 0 ? '-' : '+'}${hours}:${minutes}`
}

export function listLocalDates(from: Date, days: number, timeZone: string): string[] {
  const today = Date.parse(toWallClockIso(from, timeZone).slice(0, 10))
  return Array.from({ length: days + 1 }, (_, day) =>
    new Date(today + day * DAY_MS).toISOString().slice(0, 10),
  )
}
