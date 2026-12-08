import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: '/planning-data-flow/',
  plugins: [react()],
  server: {
    proxy: {
      // files.planning.data.gov.uk doesn't send CORS headers yet
      '/files': {
        target: 'https://files.planning.data.gov.uk',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/files/, ''),
      },
      '/datasette': {
        target: 'https://datasette.planning.data.gov.uk',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/datasette/, ''),
      },
    },
  },
})
