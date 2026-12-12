import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Configuración de Vite: React + Tailwind CSS v4.
// El servidor de desarrollo corre en http://localhost:5173 (origen permitido por CORS en el servicio).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
})
