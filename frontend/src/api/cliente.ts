// Único cliente HTTP del frontend. Toda llamada a la API pasa por aquí.
// - Hay 2 microservicios y cada uno tiene su URL base, leída de una variable (nunca se escriben IPs ni puertos):
//     VITE_API_FACTURAS_URL → facturas-service (listado y factura completa)
//     VITE_API_DETALLE_URL  → detalle-facturas-service (solo su salud, para la franja de estado;
//                             las líneas se las pide facturas-service)
//   En la fase VMs las dos apuntan al mismo gateway (http://192.168.56.10/api): Nginx reparte por la ruta.
// - Devuelve { datos, origen, ms } a partir de las cabeceras X-Origen-Dato y X-Tiempo-Ms.
// - Convierte los errores HTTP en mensajes en español.
// - No usa la caché del navegador: cada llamada llega al servicio (la insignia siempre dice la verdad).

import type { ConOrigen, Origen } from '../tipos/facturas'

/** Error de la API con el código HTTP (0 = no hubo respuesta). */
export class ErrorApi extends Error {
  /** Código HTTP: 400, 404, 500… o 0 si el servicio no respondió. */
  readonly estado: number

  constructor(mensaje: string, estado: number) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estado = estado
  }
}

/** A cuál de los 2 microservicios se llama. */
export type Servicio = 'facturas' | 'detalle'

// URL base de cada microservicio sin la barra final (así "${base}/facturas" nunca queda con doble barra).
const urlBase: Record<Servicio, string> = {
  facturas: (import.meta.env.VITE_API_FACTURAS_URL ?? '').replace(/\/+$/, ''),
  detalle: (import.meta.env.VITE_API_DETALLE_URL ?? '').replace(/\/+$/, ''),
}

// Nombre de la variable de cada servicio, para el mensaje de error si falta.
const variable: Record<Servicio, string> = {
  facturas: 'VITE_API_FACTURAS_URL',
  detalle: 'VITE_API_DETALLE_URL',
}

/** host:puerto de cada microservicio, tomado de su variable (para la franja de estado). */
export function hostDe(servicio: Servicio): string {
  try {
    return new URL(urlBase[servicio]).host
  } catch {
    return 'sin configurar'
  }
}

/** Cabecera X-Origen-Dato → 'redis' o 'postgres' (si falta, se asume PostgreSQL). */
function leerOrigen(valor: string | null): Origen {
  return valor === 'redis' ? 'redis' : 'postgres'
}

/** Extrae el mensaje de un error de NestJS: { message: string | string[] }. */
async function mensajeDeError(respuesta: Response): Promise<string | null> {
  try {
    const cuerpo: unknown = await respuesta.json()
    if (cuerpo && typeof cuerpo === 'object' && 'message' in cuerpo) {
      const mensaje = (cuerpo as { message: unknown }).message
      if (Array.isArray(mensaje)) return mensaje.join('. ')
      if (typeof mensaje === 'string') return mensaje
    }
  } catch {
    // El cuerpo no era JSON: se usa el mensaje genérico.
  }
  return null
}

/** Hace GET a `${URL base del servicio}${ruta}` y devuelve el dato con su origen y tiempo. */
export async function pedir<T>(servicio: Servicio, ruta: string): Promise<ConOrigen<T>> {
  // Sin URL configurada no se puede llamar a nada: error claro en vez de un fallo raro.
  const base = urlBase[servicio]
  if (!base) {
    throw new ErrorApi(`Falta ${variable[servicio]} en frontend/.env.local`, 0)
  }

  // Momento de inicio, por si el servicio no envía X-Tiempo-Ms.
  const inicio = performance.now()
  let respuesta: Response
  try {
    // cache: 'no-store' → el navegador no reutiliza respuestas: la petición siempre llega al servicio.
    respuesta = await fetch(`${base}${ruta}`, { cache: 'no-store' })
  } catch {
    // fetch solo falla así cuando no hay respuesta (servicio apagado, red, CORS).
    throw new ErrorApi('No se pudo conectar con el servicio', 0)
  }

  // Respuestas 4xx/5xx: se traduce el error a un mensaje en español.
  if (!respuesta.ok) {
    const mensaje = await mensajeDeError(respuesta)
    if (respuesta.status === 404) throw new ErrorApi(mensaje ?? 'No encontrado', 404)
    if (respuesta.status === 400) throw new ErrorApi(mensaje ?? 'Datos de la consulta no válidos', 400)
    throw new ErrorApi(`El servicio respondió con un error (${respuesta.status})`, respuesta.status)
  }

  // Respuesta correcta: cuerpo JSON + cabeceras de la demostración.
  const datos = (await respuesta.json()) as T
  const msCabecera = Number(respuesta.headers.get('X-Tiempo-Ms'))
  return {
    datos,
    origen: leerOrigen(respuesta.headers.get('X-Origen-Dato')),
    // Si el servicio no envía la cabecera (por ejemplo /salud), se usa el tiempo medido en el navegador.
    ms: Number.isFinite(msCabecera) && respuesta.headers.has('X-Tiempo-Ms')
      ? msCabecera
      : Math.round(performance.now() - inicio),
  }
}
