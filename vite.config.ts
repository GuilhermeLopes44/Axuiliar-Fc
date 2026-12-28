import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base relativo: funciona em qualquer hospedagem estática (Vercel, GitHub Pages, pasta local)
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
