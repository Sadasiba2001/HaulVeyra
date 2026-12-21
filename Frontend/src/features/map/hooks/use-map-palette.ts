import { useMemo } from 'react'
import { useThemeStore } from '@/stores/theme-store'
import { readMapPalette, type MapPalette } from '../config/map-palette'

export function useMapPalette(): MapPalette {
  const theme = useThemeStore((state) => state.theme)
  return useMemo(() => ({ ...readMapPalette(), theme }), [theme])
}
