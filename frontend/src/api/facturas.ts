// Funciones del microservicio 1, facturas-service (tabla orders). Todas usan el cliente único (cliente.ts).

import { pedir } from './cliente'
import type { ConOrigen, FacturaCompleta, ListaFacturas, SaludFacturas } from '../tipos/facturas'

/** GET /facturas?pagina&tamano&buscar */
export function listarFacturas(pagina: number, tamano: number, buscar: string): Promise<ConOrigen<ListaFacturas>> {
  // URLSearchParams codifica los valores (espacios, tildes, &…) para que viajen bien en la URL.
  const parametros = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) })
  const texto = buscar.trim()
  // Solo se envía "buscar" si hay texto: sin él, el servicio devuelve todas las facturas.
  if (texto) parametros.set('buscar', texto)
  return pedir<ListaFacturas>('facturas', `/facturas?${parametros.toString()}`)
}

/**
 * GET /facturas/:id → la factura completa en UNA petición: cabecera + líneas. Las líneas se las pide
 * facturas-service a detalle-facturas-service dentro de la VM 1; si el detalle falla, llegan como no disponibles.
 */
export function obtenerFactura(id: number): Promise<ConOrigen<FacturaCompleta>> {
  // encodeURIComponent: el id viaja seguro dentro de la ruta.
  return pedir<FacturaCompleta>('facturas', `/facturas/${encodeURIComponent(String(id))}`)
}

/** GET /facturas/salud */
export function saludFacturas(): Promise<ConOrigen<SaludFacturas>> {
  return pedir<SaludFacturas>('facturas', '/facturas/salud')
}
