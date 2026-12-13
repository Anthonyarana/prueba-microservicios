// Configuración de Vite (herramienta que sirve y empaqueta el frontend).
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Configuración de Vite: React + Tailwind CSS v4.
// El servidor de desarrollo corre en http://localhost:5173 (origen permitido por CORS en el servicio).
export default defineConfig({
  // Plugins: soporte de React (JSX) y de las clases de Tailwind.
  plugins: [react(), tailwindcss()],
  // strictPort: si el 5173 está ocupado, falla en vez de usar otro puerto (CORS solo permite el 5173).
  server: { port: 5173, strictPort: true },
})
