import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import { describe, expect, it } from 'vitest'
import tokens from '@/styles/tokens.css?raw'
import { RISK_LEVELS } from '@/config/risk'
import type { MapColor, MapPalette } from '../config/map-palette'
import { createMapStyle } from '../config/map-style'

const palette: MapPalette = {
  colors: new Proxy({} as Record<MapColor, string>, { get: () => '#222225' }),
  risk: Object.fromEntries(RISK_LEVELS.map((level) => [level, '#222225'])) as MapPalette['risk'],
  read: () => '#222225',
}

function getHue(color: string): number | null {
  const value = Number.parseInt(color.slice(1), 16)
  const [red, green, blue] = [value >> 16, (value >> 8) & 255, value & 255] as const
  const highest = Math.max(red, green, blue)
  const range = highest - Math.min(red, green, blue)
  if (range < 20) return null
  if (highest === red) return (((green - blue) / range) * 60 + 360) % 360
  return highest === green ? ((blue - red) / range) * 60 + 120 : ((red - green) / range) * 60 + 240
}

describe('map style', () => {
  it('is a valid MapLibre style', () => {
    expect(validateStyleMin(createMapStyle(palette)).map(({ message }) => message)).toEqual([])
  })

  it('draws weather and routes below the place labels', () => {
    const ids = createMapStyle(palette).layers.map(({ id }) => id)
    expect(ids.indexOf('route-selected')).toBeGreaterThan(ids.indexOf('road-motorway'))
    expect(ids.indexOf('route-selected')).toBeLessThan(ids.indexOf('label-city'))
    expect(ids.indexOf('checkpoints')).toBeGreaterThan(ids.indexOf('label-city'))
  })

  it('has no blue, cyan or teal in either theme', () => {
    const hues = (tokens.match(/#[0-9a-f]{6}/gi) ?? []).map(getHue)
    expect(hues.filter((hue) => hue !== null && hue > 160 && hue < 262)).toEqual([])
  })
})
