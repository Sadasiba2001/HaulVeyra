import { Moon, Sun } from 'lucide-react'
import { useThemeStore } from '@/stores/theme-store'
import { IconButton } from './icon-button'

export function ThemeToggle() {
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const isDark = theme === 'dark'

  return (
    <IconButton
      label={isDark ? 'Use light theme' : 'Use dark theme'}
      icon={isDark ? Sun : Moon}
      onClick={toggleTheme}
    />
  )
}
