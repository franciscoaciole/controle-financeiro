import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { ocrAssets } from './vite.ocr.js'

export default defineConfig({
  plugins: [react(), tailwindcss(), ocrAssets()],
  // O contrato da API (../shared) fica fora desta pasta e é usado pelo back também
  server: { fs: { allow: ['..'] } },
})