import { fromCanonical, toCanonical, type UnitSystem } from '@/lib/units'

const WEIGHT_PATTERN = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/
const DISPLAY_DIGITS = 2

export function parseCargoWeight(text: string): number {
  const trimmed = text.trim()
  return WEIGHT_PATTERN.test(trimmed) ? Number(trimmed.replaceAll(',', '')) : NaN
}

export function toCanonicalWeight(text: string, system: UnitSystem): string {
  const weight = parseCargoWeight(text)
  if (system === 'imperial' || Number.isNaN(weight)) return text
  return String(toCanonical(weight, 'weight', system))
}

export function formatCargoWeight(canonicalText: string, system: UnitSystem): string {
  const pounds = parseCargoWeight(canonicalText)
  if (Number.isNaN(pounds)) return canonicalText

  const weight = fromCanonical(pounds, 'weight', system)
  return weight.toLocaleString('en-US', { maximumFractionDigits: DISPLAY_DIGITS })
}
