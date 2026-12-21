import { WEATHER_SCALES } from '@/features/weather/config/weather-layers'
import {
  getScalePosition,
  interpolateColor,
  parseHexColor,
  type Rgb,
} from '@/features/weather/utils/weather-scale'
import type { RiskLevel } from '@/types/risk'
import type { WeatherLayerId, WeatherReading } from '@/types/weather'
import type { MapPalette } from '../config/map-palette'
import type { CorridorPiece } from './corridor-mesh'

export const COLOR_BYTES_PER_PIECE = 8

const RISK_OPACITY: Record<RiskLevel, number> = {
  low: 0.3,
  moderate: 0.75,
  high: 0.9,
  severe: 1,
  no_travel: 1,
  unknown: 0,
}

const WEAKEST_OPACITY = 0.6
const LOOKUP_SIZE = 256

type ColorPicker = (piece: CorridorPiece, fraction: number, out: Uint8Array, at: number) => void

function writeColor(out: Uint8Array, at: number, [red, green, blue]: Rgb, opacity: number) {
  out[at] = red
  out[at + 1] = green
  out[at + 2] = blue
  out[at + 3] = Math.round(opacity * 255)
}

function createRiskPicker(readings: WeatherReading[], palette: MapPalette): ColorPicker {
  const colors = Object.fromEntries(
    Object.entries(palette.risk).map(([level, color]) => [level, parseHexColor(color)]),
  ) as Record<RiskLevel, Rgb>

  return ({ checkpointIndex }, _, out, at) => {
    const level = readings[checkpointIndex]?.risk_level ?? 'unknown'
    writeColor(out, at, colors[level], RISK_OPACITY[level])
  }
}

function createMeasurementPicker(
  readings: WeatherReading[],
  layer: Exclude<WeatherLayerId, 'risk'>,
  palette: MapPalette,
): ColorPicker {
  const scale = WEATHER_SCALES[layer]
  const stops = scale.colorTokens.map((token) => parseHexColor(palette.read(token)))
  const lookup = Array.from({ length: LOOKUP_SIZE }, (_, index) =>
    interpolateColor(stops, index / (LOOKUP_SIZE - 1)),
  )

  return ({ checkpointIndex }, fraction, out, at) => {
    const from = readings[checkpointIndex]?.[layer] ?? null
    const to = readings[checkpointIndex + 1]?.[layer] ?? null
    const start = from ?? to
    const end = to ?? from
    const coverage = (from === null ? 0 : 1 - fraction) + (to === null ? 0 : fraction)
    if (start === null || end === null) {
      out.fill(0, at, at + 4)
      return
    }

    const position = getScalePosition(start + (end - start) * fraction, scale)
    const color = lookup[Math.round(position * (LOOKUP_SIZE - 1))] as Rgb
    writeColor(out, at, color, coverage * (WEAKEST_OPACITY + (1 - WEAKEST_OPACITY) * position))
  }
}

export function paintCorridor(
  pieces: CorridorPiece[],
  readings: WeatherReading[],
  layer: WeatherLayerId,
  palette: MapPalette,
): Uint8Array {
  const out = new Uint8Array(pieces.length * COLOR_BYTES_PER_PIECE)
  const pickColor =
    layer === 'risk'
      ? createRiskPicker(readings, palette)
      : createMeasurementPicker(readings, layer, palette)

  pieces.forEach((piece, index) => {
    const at = index * COLOR_BYTES_PER_PIECE
    pickColor(piece, piece.startFraction, out, at)
    pickColor(piece, piece.endFraction, out, at + 4)
  })
  return out
}
