import { useMemo } from 'react'
import {
  formatMeters,
  formatQuantity,
  formatScaleTick,
  getUnitSymbol,
  localizeUnits,
  type Quantity,
} from '@/lib/units'
import { usePreferencesStore } from '@/stores/preferences-store'

export function useUnits() {
  const system = usePreferencesStore((state) => state.units)

  return useMemo(
    () => ({
      system,
      format: (value: number, quantity: Quantity) => formatQuantity(value, quantity, system),
      formatMeters: (meters: number) => formatMeters(meters, system),
      formatTick: (value: number, quantity: Quantity) => formatScaleTick(value, quantity, system),
      getSymbol: (quantity: Quantity) => getUnitSymbol(quantity, system),
      localize: (text: string) => localizeUnits(text, system),
    }),
    [system],
  )
}
