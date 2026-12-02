
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  server: { proxy: { '/api': 'http://127.0.0.1:3001' } },
devtools: {
    apply: 'serve',
  },
  plugins: [react()],
  optimizeDeps: {
    exclude: ['pyodide'],
  },
})

