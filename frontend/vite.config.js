import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // O contrato da API (../shared) fica fora desta pasta e é usado pelo back também
  server: { fs: { allow: ['..'] } },
})