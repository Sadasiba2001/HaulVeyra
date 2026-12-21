const WEIGHT_PATTERN = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/
const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 })

export function parseCargoWeight(text: string): number {
  const trimmed = text.trim()
  return WEIGHT_PATTERN.test(trimmed) ? Number(trimmed.replaceAll(',', '')) : NaN
}

export function formatCargoWeight(text: string): string {
  const weight = parseCargoWeight(text)
  return Number.isNaN(weight) ? text : formatter.format(weight)
}
