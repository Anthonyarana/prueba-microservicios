import { useQuery } from '@tanstack/react-query'
import { obtenerFactura } from '../api/facturas'
import { formatearDescuento, formatearFecha, formatearMonto } from '../utilidades/formato'
import { EstadoError } from './EstadoError'
import { InsigniaOrigen } from './InsigniaOrigen'

interface Props {
  orderId: number
  /** Cambia en cada apertura para forzar una petición real aunque la factura ya se haya visto. */
  apertura: number
  onCerrar: () => void
}

// Panel lateral con la cabecera y las líneas (order_details) de la factura elegida.
export function DetalleFactura({ orderId, apertura, onCerrar }: Props) {
  const consulta = useQuery({
    queryKey: ['factura', orderId, apertura],
    queryFn: () => obtenerFactura(orderId),
  })

  const detalle = consulta.data?.datos

  return (
    <aside className="flex w-full flex-col gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200 lg:w-[30rem] lg:shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-800">Factura {orderId}</h2>
        <div className="flex items-center gap-2">
          {consulta.isFetching && <span className="text-xs text-gray-500">Consultando…</span>}
          {consulta.data && <InsigniaOrigen origen={consulta.data.origen} ms={consulta.data.ms} />}
          <button
            type="button"
            onClick={() => void consulta.refetch()}
            disabled={consulta.isFetching}
            className="rounded-lg bg-gray-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700 disabled:opacity-50"
          >
            Recargar
          </button>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar detalle"
            className="rounded-lg border border-gray-300 px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
          >
            ✕
          </button>
        </div>
      </div>

      {consulta.isPending && <p className="py-8 text-center text-sm text-gray-500">Cargando…</p>}

      {consulta.isError && (
        <EstadoError
          mensaje={consulta.error.message}
          onReintentar={() => void consulta.refetch()}
          reintentando={consulta.isFetching}
        />
      )}

      {detalle && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-gray-500">Fecha</dt>
            <dd>{formatearFecha(detalle.factura.fecha)}</dd>
            <dt className="text-gray-500">Requerida</dt>
            <dd>{formatearFecha(detalle.factura.fechaRequerida)}</dd>
            <dt className="text-gray-500">Enviada</dt>
            <dd>{formatearFecha(detalle.factura.fechaEnvio)}</dd>
            <dt className="text-gray-500">Cliente</dt>
            <dd>
              {detalle.factura.cliente} <span className="text-gray-400">({detalle.factura.clienteId})</span>
            </dd>
            <dt className="text-gray-500">Enviar a</dt>
            <dd>
              {detalle.factura.enviarA}, {detalle.factura.ciudad} ({detalle.factura.pais})
            </dd>
          </dl>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="px-2 py-2">Producto</th>
                  <th className="px-2 py-2 text-right">Precio</th>
                  <th className="px-2 py-2 text-right">Cant.</th>
                  <th className="px-2 py-2 text-right">Desc.</th>
                  <th className="px-2 py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {detalle.lineas.map((l) => (
                  <tr key={l.productId} className="border-b border-gray-100">
                    <td className="px-2 py-1.5">{l.producto}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatearMonto(l.precioUnitario)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{l.cantidad}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatearDescuento(l.descuento)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatearMonto(l.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="px-2 pt-2" colSpan={4}>
                    Total
                  </td>
                  <td className="px-2 pt-2 text-right tabular-nums">{formatearMonto(detalle.totalLineas)}</td>
                </tr>
                <tr className="text-gray-600">
                  <td className="px-2" colSpan={4}>
                    Flete (aparte)
                  </td>
                  <td className="px-2 text-right tabular-nums">{formatearMonto(detalle.factura.flete)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </aside>
  )
}
