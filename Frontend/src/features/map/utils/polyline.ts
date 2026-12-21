import type { Position } from '@/types/weather-timeline'

const CHUNK_BITS = 5
const CHUNK_MASK = 0x1f
const CONTINUATION_BIT = 0x20
const CHARACTER_OFFSET = 63

export class MalformedPolylineError extends Error {
  constructor() {
    super('The encoded polyline is malformed')
    this.name = 'MalformedPolylineError'
  }
}

export function decodePolyline(encoded: string, precision: number): Position[] {
  const factor = 10 ** precision
  const positions: Position[] = []
  let index = 0
  let latitude = 0
  let longitude = 0

  const readDelta = () => {
    let result = 0
    let shift = 0
    let chunk: number
    do {
      chunk = encoded.charCodeAt(index++) - CHARACTER_OFFSET
      if (!(chunk >= 0)) throw new MalformedPolylineError()
      result |= (chunk & CHUNK_MASK) << shift
      shift += CHUNK_BITS
    } while (chunk >= CONTINUATION_BIT)
    return result & 1 ? ~(result >> 1) : result >> 1
  }

  while (index < encoded.length) {
    latitude += readDelta()
    longitude += readDelta()
    const position: Position = [longitude / factor, latitude / factor]
    if (Math.abs(position[0]) > 180 || Math.abs(position[1]) > 90)
      throw new MalformedPolylineError()
    positions.push(position)
  }

  return positions
}
