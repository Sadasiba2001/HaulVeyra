import type { Coordinates } from '@/types/api'
import { hasValidCoordinates } from './location'

const COORDINATE_TEXT = /^[\s\d.,+\-−°NSEW]*\d[\s\d.,+\-−°NSEW]*,[\s\d.,+\-−°NSEW]*$/i
const COORDINATE_PAIR =
  /^\s*([+\-−]?\d+(?:\.\d+)?)\s*°?\s*([NS]?)\s*,\s*([+\-−]?\d+(?:\.\d+)?)\s*°?\s*([EW]?)\s*$/i

const FORMAT_HINT = 'Enter latitude, then longitude, for example 20.2961, 85.8245.'

export type CoordinateText =
  | { status: 'none' }
  | { status: 'incomplete'; message: string }
  | { status: 'valid'; coordinates: Coordinates }

function readDegrees(number: string | undefined, hemisphere: string | undefined): number {
  const degrees = Number((number ?? '').replace('−', '-'))
  return /[SW]/i.test(hemisphere ?? '') ? -Math.abs(degrees) : degrees
}

export function readCoordinates(text: string): CoordinateText {
  if (!COORDINATE_TEXT.test(text)) return { status: 'none' }

  const pair = COORDINATE_PAIR.exec(text)
  if (!pair) return { status: 'incomplete', message: FORMAT_HINT }

  const coordinates = {
    latitude: readDegrees(pair[1], pair[2]),
    longitude: readDegrees(pair[3], pair[4]),
  }
  if (hasValidCoordinates(coordinates)) return { status: 'valid', coordinates }
  return {
    status: 'incomplete',
    message: `Latitude goes from -90 to 90 and longitude from -180 to 180. ${FORMAT_HINT}`,
  }
}
