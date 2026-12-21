import type { Map as MapInstance, StyleImageMetadata } from 'maplibre-gl'
import { RISK_LEVELS } from '@/config/risk'
import { RISK_SHAPES, RISK_SHAPE_SIZE } from '@/config/risk-shapes'
import type { RiskLevel } from '@/types/risk'
import type { MapPalette } from '../config/map-palette'

const PIXEL_RATIO = 3
const RISK_ICON_SIZE = 22
const ENDPOINT_SIZE = 26
const LABEL_SIZE = 24
const LABEL_RADIUS = 6

type Draw = (context: CanvasRenderingContext2D) => void

interface MapImage {
  id: string
  size: number
  draw: Draw
  metadata?: Partial<StyleImageMetadata>
}

function drawRiskIcon(level: RiskLevel, { colors, risk }: MapPalette): Draw {
  const { body, detail, isHollow } = RISK_SHAPES[level]

  return (context) => {
    const scale = 14 / RISK_SHAPE_SIZE
    context.translate((RISK_ICON_SIZE - 14) / 2, (RISK_ICON_SIZE - 14) / 2)
    context.scale(scale, scale)
    context.lineCap = 'round'
    context.lineJoin = 'round'

    const shape = new Path2D(body)
    context.strokeStyle = isHollow ? colors.surface : colors.symbolDetail
    context.lineWidth = 4.5
    context.stroke(shape)
    context.fillStyle = isHollow ? colors.surface : risk[level]
    context.fill(shape)

    context.strokeStyle = isHollow ? risk[level] : colors.symbolDetail
    context.lineWidth = isHollow ? 1.75 : 2
    if (isHollow) context.stroke(shape)
    if (detail) context.stroke(new Path2D(detail))
  }
}

function drawEndpoint(kind: 'origin' | 'destination', { colors }: MapPalette): Draw {
  return (context) => {
    const center = ENDPOINT_SIZE / 2
    const addShape = (radius: number) => {
      context.beginPath()
      if (kind === 'origin') context.arc(center, center, radius, 0, Math.PI * 2)
      else context.rect(center - radius, center - radius, radius * 2, radius * 2)
    }
    const layers = [
      [12, colors.surface],
      [9.5, colors.route],
      [4.5, colors.surface],
    ] as const
    layers.forEach(([radius, color]) => {
      addShape(radius)
      context.fillStyle = color
      context.fill()
    })
  }
}

function drawLabel(background: string, border: string): Draw {
  return (context) => {
    context.beginPath()
    context.roundRect(1, 1, LABEL_SIZE - 2, LABEL_SIZE - 2, LABEL_RADIUS)
    context.fillStyle = background
    context.fill()
    context.strokeStyle = border
    context.lineWidth = 1
    context.stroke()
  }
}

function listImages(palette: MapPalette): MapImage[] {
  const stretch: [number, number][] = [
    [LABEL_RADIUS * 1.5 * PIXEL_RATIO, (LABEL_SIZE - LABEL_RADIUS * 1.5) * PIXEL_RATIO],
  ]
  const metadata = { stretchX: stretch, stretchY: stretch }
  const { surface, selected, routeAlternative, symbolDetail } = palette.colors

  return [
    ...RISK_LEVELS.map((level) => ({
      id: `risk-${level}`,
      size: RISK_ICON_SIZE,
      draw: drawRiskIcon(level, palette),
    })),
    ...(['origin', 'destination'] as const).map((kind) => ({
      id: `endpoint-${kind}`,
      size: ENDPOINT_SIZE,
      draw: drawEndpoint(kind, palette),
    })),
    {
      id: 'route-label',
      size: LABEL_SIZE,
      draw: drawLabel(surface, routeAlternative),
      metadata,
    },
    {
      id: 'route-label-selected',
      size: LABEL_SIZE,
      draw: drawLabel(selected, symbolDetail),
      metadata,
    },
  ]
}

function renderImage({ size, draw }: MapImage): ImageData {
  const canvas = document.createElement('canvas')
  canvas.width = size * PIXEL_RATIO
  canvas.height = size * PIXEL_RATIO
  const context = canvas.getContext('2d')
  if (!context) throw new Error('A 2D canvas is not available')
  context.scale(PIXEL_RATIO, PIXEL_RATIO)
  draw(context)
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

export function setMapImages(map: MapInstance, palette: MapPalette) {
  for (const image of listImages(palette)) {
    const data = renderImage(image)
    if (map.hasImage(image.id)) map.updateImage(image.id, data)
    else map.addImage(image.id, data, { pixelRatio: PIXEL_RATIO, ...image.metadata })
  }
}
