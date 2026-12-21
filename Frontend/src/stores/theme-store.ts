import { create } from 'zustand'
import { readPreference, storePreference } from '@/lib/stored-preference'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'haulveyra-theme'

interface ThemeState {
  theme: Theme
  toggleTheme: () => void
}

function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.toggle('light', theme === 'light')
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--background').trim())
}

export const useThemeStore = create<ThemeState>()((set, get) => {
  const theme = readPreference<Theme>(STORAGE_KEY, ['dark', 'light'])
  applyTheme(theme)

  return {
    theme,
    toggleTheme: () => {
      const nextTheme = get().theme === 'dark' ? 'light' : 'dark'
      applyTheme(nextTheme)
      storePreference(STORAGE_KEY, nextTheme)
      set({ theme: nextTheme })
    },
  }
})
