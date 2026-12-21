import type { WeatherScale } from '../config/weather-layers'

export type Rgb = readonly [red: number, green: number, blue: number]

export function getScalePosition(value: number, { ticks }: Pick<WeatherScale, 'ticks'>): number {
  const lastIndex = ticks.length - 1
  const upperIndex = ticks.findIndex((tick) => tick > value)
  if (upperIndex === -1) return 1
  if (upperIndex === 0) return 0

  const lower = ticks[upperIndex - 1] ?? 0
  const upper = ticks[upperIndex] ?? lower
  return (upperIndex - 1 + (value - lower) / (upper - lower)) / lastIndex
}

export function parseHexColor(color: string): Rgb {
  const digits = color.trim().replace('#', '')
  const fullDigits = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits
  const value = Number.parseInt(fullDigits, 16)
  if (fullDigits.length !== 6 || Number.isNaN(value)) {
    throw new Error(`Expected a hex color but received "${color}"`)
  }
  return [value >> 16, (value >> 8) & 0xff, value & 0xff]
}

export function interpolateColor(stops: readonly Rgb[], position: number): Rgb {
  const scaled = Math.min(1, Math.max(0, position)) * (stops.length - 1)
  const index = Math.min(Math.floor(scaled), stops.length - 2)
  const from = stops[index] as Rgb
  const to = stops[index + 1] as Rgb
  const mix = (channel: 0 | 1 | 2) =>
    Math.round(from[channel] + (to[channel] - from[channel]) * (scaled - index))
  return [mix(0), mix(1), mix(2)]
}
