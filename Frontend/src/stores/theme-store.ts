import { create } from 'zustand'

export type Theme = 'dark' | 'light'

const STORAGE_KEY = 'haulveyra-theme'

interface ThemeState {
  theme: Theme
  toggleTheme: () => void
}

function readStoredTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function storeTheme(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    return
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.toggle('light', theme === 'light')
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', getComputedStyle(root).getPropertyValue('--background').trim())
}

export const useThemeStore = create<ThemeState>()((set, get) => {
  const theme = readStoredTheme()
  applyTheme(theme)

  return {
    theme,
    toggleTheme: () => {
      const nextTheme = get().theme === 'dark' ? 'light' : 'dark'
      applyTheme(nextTheme)
      storeTheme(nextTheme)
      set({ theme: nextTheme })
    },
  }
})
