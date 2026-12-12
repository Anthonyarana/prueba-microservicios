// Único cliente HTTP del frontend. Toda llamada a la API pasa por aquí.
// - Lee la URL base de VITE_API_URL (nunca se escriben IPs ni puertos en el código).
// - Devuelve { datos, origen, ms } a partir de las cabeceras X-Origen-Dato y X-Tiempo-Ms.
// - Convierte los errores HTTP en mensajes en español.
// - No usa la caché del navegador: cada llamada llega al servicio (la insignia siempre dice la verdad).

import type { ConOrigen, Origen } from '../tipos/facturas'

/** Error de la API con el código HTTP (0 = no hubo respuesta). */
export class ErrorApi extends Error {
  readonly estado: number

  constructor(mensaje: string, estado: number) {
    super(mensaje)
    this.name = 'ErrorApi'
    this.estado = estado
  }
}

const urlBase = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

/** host:puerto de la API, tomado de VITE_API_URL (para la franja de estado). */
export const hostApi = (() => {
  try {
    return new URL(urlBase).host
  } catch {
    return 'sin configurar'
  }
})()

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

/** Hace GET a `${VITE_API_URL}${ruta}` y devuelve el dato con su origen y tiempo. */
export async function pedir<T>(ruta: string): Promise<ConOrigen<T>> {
  if (!urlBase) {
    throw new ErrorApi('Falta VITE_API_URL en frontend/.env.local', 0)
  }

  const inicio = performance.now()
  let respuesta: Response
  try {
    respuesta = await fetch(`${urlBase}${ruta}`, { cache: 'no-store' })
  } catch {
    throw new ErrorApi('No se pudo conectar con el servicio', 0)
  }

  if (!respuesta.ok) {
    const mensaje = await mensajeDeError(respuesta)
    if (respuesta.status === 404) throw new ErrorApi(mensaje ?? 'Factura no encontrada', 404)
    if (respuesta.status === 400) throw new ErrorApi(mensaje ?? 'Datos de la consulta no válidos', 400)
    throw new ErrorApi(`El servicio respondió con un error (${respuesta.status})`, respuesta.status)
  }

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
