export const UNIT_SYSTEMS = ['imperial', 'metric'] as const

export type UnitSystem = (typeof UNIT_SYSTEMS)[number]
export type Quantity = 'distance' | 'weight' | 'shortDistance' | 'speed' | 'rain' | 'snow'

interface Unit {
  symbol: string
  perCanonicalUnit: number
  digits: number
}

const SHORT_DISTANCE = 10
const METERS_PER_MILE = 1609.344
const LONGEST_SHORT_DISTANCE_METERS = 800

const UNITS: Record<Quantity, Record<UnitSystem, Unit>> = {
  distance: {
    imperial: { symbol: 'mi', perCanonicalUnit: 1, digits: 0 },
    metric: { symbol: 'km', perCanonicalUnit: 1.609344, digits: 0 },
  },
  shortDistance: {
    imperial: { symbol: 'ft', perCanonicalUnit: 1 / 0.3048, digits: 0 },
    metric: { symbol: 'm', perCanonicalUnit: 1, digits: 0 },
  },
  weight: {
    imperial: { symbol: 'lb', perCanonicalUnit: 1, digits: 1 },
    metric: { symbol: 'kg', perCanonicalUnit: 0.45359237, digits: 1 },
  },
  speed: {
    imperial: { symbol: 'mph', perCanonicalUnit: 1, digits: 0 },
    metric: { symbol: 'km/h', perCanonicalUnit: 1.609344, digits: 0 },
  },
  rain: {
    imperial: { symbol: 'in/hr', perCanonicalUnit: 1, digits: 2 },
    metric: { symbol: 'mm/hr', perCanonicalUnit: 25.4, digits: 1 },
  },
  snow: {
    imperial: { symbol: 'in/hr', perCanonicalUnit: 1, digits: 2 },
    metric: { symbol: 'cm/hr', perCanonicalUnit: 2.54, digits: 1 },
  },
}

const TEXT_QUANTITIES = new Map<string, Quantity>([
  ['miles', 'distance'],
  ['mph', 'speed'],
  ['lb', 'weight'],
  ['in/hr', 'rain'],
])
const TEXT_MEASUREMENTS = /(\d[\d,]*(?:\.\d+)?(?:e-?\d+)?) (miles|mph|lb|in\/hr)/g

function formatNumber(value: number, digits: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: digits })
}

export function getUnitSymbol(quantity: Quantity, system: UnitSystem): string {
  return UNITS[quantity][system].symbol
}

export function fromCanonical(value: number, quantity: Quantity, system: UnitSystem): number {
  return value * UNITS[quantity][system].perCanonicalUnit
}

export function toCanonical(value: number, quantity: Quantity, system: UnitSystem): number {
  return value / UNITS[quantity][system].perCanonicalUnit
}

export function formatQuantity(value: number, quantity: Quantity, system: UnitSystem): string {
  const { symbol, digits } = UNITS[quantity][system]
  const converted = fromCanonical(value, quantity, system)
  const isShortDistance = quantity === 'distance' && converted < SHORT_DISTANCE
  return `${formatNumber(converted, isShortDistance ? 1 : digits)} ${symbol}`
}

export function formatMeters(meters: number, system: UnitSystem): string {
  return meters <= LONGEST_SHORT_DISTANCE_METERS
    ? formatQuantity(meters, 'shortDistance', system)
    : formatQuantity(meters / METERS_PER_MILE, 'distance', system)
}

export function formatScaleTick(value: number, quantity: Quantity, system: UnitSystem): string {
  const { digits } = UNITS[quantity][system]
  return formatNumber(fromCanonical(value, quantity, system), digits)
}

export function localizeUnits(text: string, system: UnitSystem): string {
  if (system === 'imperial') return text

  return text.replace(TEXT_MEASUREMENTS, (original, number: string, unit: string) => {
    const isSnow = unit === 'in/hr' && /snow/i.test(text)
    const quantity = isSnow ? 'snow' : TEXT_QUANTITIES.get(unit)
    if (!quantity) return original
    const converted = fromCanonical(Number(number.replaceAll(',', '')), quantity, system)
    return `${formatNumber(converted, 1)} ${getUnitSymbol(quantity, system)}`
  })
}
