// Funciones de acceso a las facturas. Todas llaman a la API con el cliente único (cliente.ts).

import { pedir } from './cliente'
import type { ConOrigen, FacturaDetalle, ListaFacturas, RespuestaSalud } from '../tipos/facturas'

/** GET /facturas?pagina&tamano&buscar */
export function listarFacturas(pagina: number, tamano: number, buscar: string): Promise<ConOrigen<ListaFacturas>> {
  const parametros = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) })
  const texto = buscar.trim()
  if (texto) parametros.set('buscar', texto)
  return pedir<ListaFacturas>(`/facturas?${parametros.toString()}`)
}

/** GET /facturas/:id */
export function obtenerFactura(id: number): Promise<ConOrigen<FacturaDetalle>> {
  return pedir<FacturaDetalle>(`/facturas/${encodeURIComponent(String(id))}`)
}

/** GET /facturas/salud */
export function salud(): Promise<ConOrigen<RespuestaSalud>> {
  return pedir<RespuestaSalud>('/facturas/salud')
}
