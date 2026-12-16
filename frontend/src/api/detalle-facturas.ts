// Funciones del microservicio 2, detalle-facturas-service (tabla order_details). Usan el cliente único (cliente.ts).
// Las líneas de una factura ya no se piden desde aquí: las pide facturas-service (principio X).
// Desde el navegador solo se consulta la salud del detalle, para la franja de estado.

import { pedir } from './cliente'
import type { ConOrigen, SaludDetalle } from '../tipos/facturas'

/** GET /detalle-facturas/salud */
export function saludDetalle(): Promise<ConOrigen<SaludDetalle>> {
  return pedir<SaludDetalle>('detalle', '/detalle-facturas/salud')
}
