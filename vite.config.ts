import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  server: {
    headers: isolationHeaders,
    proxy: { '/api': 'http://127.0.0.1:3001' },
  },
  preview: {
    headers: isolationHeaders,
  },
  devtools: {
    apply: 'serve',
  },
  plugins: [react()],
  optimizeDeps: {
    exclude: ['pyodide'],
  },
})