// Funciones de acceso a las facturas. Con VITE_USAR_DATOS_PRUEBA=true responden desde datosDePrueba.ts
// imitando al servicio (mismo orden, filtro y paginación); si no, llaman a la API con el cliente único.

import { ErrorApi, pedir } from './cliente'
import { facturasDePrueba } from './datosDePrueba'
import type { ConOrigen, FacturaDetalle, FacturaResumen, ListaFacturas, RespuestaSalud } from '../tipos/facturas'

export const usarDatosDePrueba = import.meta.env.VITE_USAR_DATOS_PRUEBA === 'true'

function deResumenDePrueba(d: FacturaDetalle): FacturaResumen {
  const { factura } = d
  return {
    orderId: factura.orderId,
    fecha: factura.fecha,
    clienteId: factura.clienteId,
    cliente: factura.cliente,
    pais: factura.pais,
    flete: factura.flete,
    total: d.totalLineas,
  }
}

function enPrueba<T>(datos: T): Promise<ConOrigen<T>> {
  return Promise.resolve({ datos, origen: 'prueba', ms: 0 })
}

/** GET /facturas?pagina&tamano&buscar */
export function listarFacturas(pagina: number, tamano: number, buscar: string): Promise<ConOrigen<ListaFacturas>> {
  const texto = buscar.trim()

  if (usarDatosDePrueba) {
    const filtradas = facturasDePrueba
      .map(deResumenDePrueba)
      .filter((f) => !texto || f.cliente.toLowerCase().includes(texto.toLowerCase()) || String(f.orderId) === texto)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.orderId - a.orderId)
    const inicio = (pagina - 1) * tamano
    return enPrueba({ datos: filtradas.slice(inicio, inicio + tamano), total: filtradas.length, pagina, tamano })
  }

  const parametros = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) })
  if (texto) parametros.set('buscar', texto)
  return pedir<ListaFacturas>(`/facturas?${parametros.toString()}`)
}

/** GET /facturas/:id */
export function obtenerFactura(id: number): Promise<ConOrigen<FacturaDetalle>> {
  if (usarDatosDePrueba) {
    const encontrada = facturasDePrueba.find((f) => f.factura.orderId === id)
    if (!encontrada) return Promise.reject(new ErrorApi('Factura no encontrada', 404))
    return enPrueba(encontrada)
  }
  return pedir<FacturaDetalle>(`/facturas/${encodeURIComponent(String(id))}`)
}

/** GET /facturas/salud */
export function salud(): Promise<ConOrigen<RespuestaSalud>> {
  if (usarDatosDePrueba) {
    return enPrueba({
      servicio: 'datos de prueba',
      entorno: 'prueba',
      redis: { ok: false, ms: null, host: '—' },
      postgres: { ok: false, ms: null, host: '—', facturas: null },
    })
  }
  return pedir<RespuestaSalud>('/facturas/salud')
}
