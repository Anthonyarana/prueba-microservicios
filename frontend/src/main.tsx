// Punto de entrada del frontend: crea el cliente de consultas y dibuja la aplicación en <div id="root">.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

// Sin caché en el navegador: cada apertura o recarga pide al servicio (aclaración 3 de la especificación),
// así la insignia muestra siempre el origen real (Redis o PostgreSQL) de esa petición.
const clienteConsultas = new QueryClient({
  defaultOptions: {
    queries: {
      // El dato se considera viejo al instante: no se reutiliza sin preguntar al servicio.
      staleTime: 0,
      // No se guarda en memoria cuando ya no se muestra.
      gcTime: 0,
      // No se vuelve a pedir solo por cambiar de pestaña o ventana.
      refetchOnWindowFocus: false,
      // Si falla, se muestra el error enseguida (el usuario decide si reintentar).
      retry: false,
    },
  },
})

// Dibuja <App /> dentro de <div id="root"> (index.html).
// StrictMode avisa de problemas en desarrollo; QueryClientProvider da acceso a las consultas a toda la app.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={clienteConsultas}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
