// Funciones del microservicio 2, detalle-facturas-service (tabla order_details). Usan el cliente único (cliente.ts).
// El frontend pide la cabecera y las líneas por separado y las junta en pantalla:
// los microservicios no se llaman entre sí.

import { pedir } from './cliente'
import type { ConOrigen, LineasDeFactura, SaludDetalle } from '../tipos/facturas'

/** GET /detalle-facturas/:id → líneas de la factura y su total. */
export function obtenerLineas(id: number): Promise<ConOrigen<LineasDeFactura>> {
  // encodeURIComponent: el id viaja seguro dentro de la ruta.
  return pedir<LineasDeFactura>('detalle', `/detalle-facturas/${encodeURIComponent(String(id))}`)
}

/** GET /detalle-facturas/salud */
export function saludDetalle(): Promise<ConOrigen<SaludDetalle>> {
  return pedir<SaludDetalle>('detalle', '/detalle-facturas/salud')
}
