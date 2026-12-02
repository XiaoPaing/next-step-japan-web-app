/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Write `@/components/Header` instead of `../../components/Header`.
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  build: {
    rolldownOptions: {
      output: {
        // The core libraries every page needs go in their own "vendor" file. They change
        // much less often than our code, so browsers keep them cached across our updates.
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /node_modules[\\/](\.pnpm[\\/])?(react|react-dom|react-router|scheduler|@tanstack|i18next|react-i18next)/,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    // In development, send /api/... requests to the Flask backend.
    // The browser sees one address, so no CORS problems while coding.
    proxy: {
      '/api': 'http://localhost:5001',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
