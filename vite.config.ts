import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // The site's security policy only allows fonts loaded from their own files.
  build: { assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined) },
  plugins: [react()],
})
