import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

const DEFAULT_BACKEND_URL = 'http://127.0.0.1:8000'

export default defineConfig(({ mode }) => {
  const { BACKEND_PROXY_TARGET } = loadEnv(mode, import.meta.dirname, 'BACKEND_')

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      proxy: {
        '/api': {
          target: BACKEND_PROXY_TARGET || DEFAULT_BACKEND_URL,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test/setup.ts',
      restoreMocks: true,
    },
  }
})
