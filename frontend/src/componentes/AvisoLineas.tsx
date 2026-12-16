import type { MotivoNoDisponible } from '../tipos/facturas'

interface Props {
  /** Por qué no llegaron las líneas (lo informa facturas-service). */
  motivo: MotivoNoDisponible
  /** Mensaje en español que envía facturas-service. */
  mensaje: string
  /** Vuelve a pedir la factura completa. */
  onReintentar: () => void
  /** true mientras se reintenta. */
  reintentando: boolean
}

// Explicación de cada motivo para quien mira la demostración: qué pasó con detalle-facturas-service.
const explicacion: Record<MotivoNoDisponible, string> = {
  inaccesible: 'facturas-service no pudo conectarse con detalle-facturas-service.',
  'tiempo-agotado': 'detalle-facturas-service no contestó a tiempo y facturas-service dejó de esperar.',
  error: 'detalle-facturas-service contestó, pero con un error.',
  'sin-lineas': 'detalle-facturas-service no encontró líneas para esta factura.',
}

// Aviso en lugar de las líneas cuando facturas-service no pudo obtenerlas de detalle-facturas-service.
// Es ámbar, no rojo: la factura SÍ se abrió (la cabecera está arriba); solo falta una parte. Así se ve la
// degradación: un microservicio falla y el otro sigue respondiendo.
export function AvisoLineas({ motivo, mensaje, onReintentar, reintentando }: Props) {
  // Sin líneas no es un fallo: no tiene sentido reintentar.
  const sePuedeReintentar = motivo !== 'sin-lineas'
  return (
    // role="status": los lectores de pantalla lo anuncian sin interrumpir (no es un error de toda la factura).
    <div role="status" className="my-2 flex flex-col items-center gap-2 rounded-lg bg-amber-50 px-4 py-6 text-center ring-1 ring-amber-200">
      <p className="text-sm font-medium text-amber-900">Líneas no disponibles: {mensaje}</p>
      <p className="text-xs text-amber-800">{explicacion[motivo]} La cabecera sí llegó.</p>
      {sePuedeReintentar && (
        <button
          type="button"
          onClick={onReintentar}
          disabled={reintentando}
          className="rounded-lg bg-amber-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 disabled:opacity-50"
        >
          {reintentando ? 'Reintentando…' : 'Reintentar'}
        </button>
      )}
    </div>
  )
}
