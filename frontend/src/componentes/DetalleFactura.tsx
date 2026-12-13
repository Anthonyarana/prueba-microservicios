import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { obtenerFactura } from '../api/facturas'
import { formatearDescuento, formatearFecha, formatearMonto } from '../utilidades/formato'
import { BotonRecargar } from './BotonRecargar'
import { EstadoError } from './EstadoError'
import { InsigniaOrigen } from './InsigniaOrigen'

interface Props {
  /** Número de la factura a mostrar. */
  orderId: number
  /** Cambia en cada apertura para forzar una petición real aunque la factura ya se haya visto. */
  apertura: number
  /** Cierra el panel. */
  onCerrar: () => void
}

// Detalle de la factura elegida (cabecera + líneas de order_details).
// - Escritorio (lg): panel lateral fijo al desplazar la página; las líneas se desplazan dentro del panel y la
//   cabecera (con Recargar) y los totales quedan siempre a la vista.
// - Móvil: hoja a pantalla completa, con Cerrar arriba. Escape también la cierra.
export function DetalleFactura({ orderId, apertura, onCerrar }: Props) {
  // Pide GET /api/facturas/:id. La clave incluye "apertura": cada apertura es una consulta nueva.
  const consulta = useQuery({
    queryKey: ['factura', orderId, apertura],
    queryFn: () => obtenerFactura(orderId),
  })
  // Referencia al botón ✕ para poder darle el foco.
  const botonCerrar = useRef<HTMLButtonElement>(null)

  // Al abrir, el foco va al panel (útil con teclado y en móvil); Escape cierra.
  useEffect(() => {
    botonCerrar.current?.focus({ preventScroll: true })
  }, [orderId, apertura])

  // Escucha el teclado mientras el panel está abierto; al cerrarlo se quita el oyente.
  useEffect(() => {
    const alPulsar = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [onCerrar])

  // Datos de la factura (undefined mientras carga o si hubo error).
  const detalle = consulta.data?.datos

  return (
    <aside
      key={apertura}
      aria-labelledby="titulo-detalle"
      className="animar-aparicion fixed inset-0 z-40 flex flex-col bg-white lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:max-h-[calc(100vh-2rem)] lg:w-[32rem] lg:shrink-0 lg:rounded-xl lg:shadow-sm lg:ring-1 lg:ring-gray-200 xl:w-[36rem]"
    >
      {/* Cabecera: título, insignia de origen, Recargar y Cerrar. */}
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-100 p-4">
        <div>
          <h2 id="titulo-detalle" className="text-lg font-semibold text-gray-900">
            Factura <span className="tabular-nums">{orderId}</span>
          </h2>
          <p className="text-xs text-gray-500">Origen y tiempo de la última consulta</p>
        </div>
        <div className="flex items-center gap-2">
          {consulta.data && <InsigniaOrigen origen={consulta.data.origen} ms={consulta.data.ms} />}
          <BotonRecargar onClick={() => void consulta.refetch()} cargando={consulta.isFetching} />
          <button
            ref={botonCerrar}
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar detalle"
            title="Cerrar (Esc)"
            className="rounded-lg border border-gray-300 px-2.5 py-1.5 text-sm text-gray-600 transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            ✕
          </button>
        </div>
      </header>

      {/* Cuerpo desplazable: cargando, error o los datos. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {/* Mientras llega la primera respuesta: barras grises. */}
        {consulta.isPending && (
          <div aria-hidden="true" className="flex flex-col gap-2 py-2">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="h-3 rounded bg-gray-200" />
            ))}
          </div>
        )}

        {consulta.isError && (
          <EstadoError
            mensaje={consulta.error.message}
            onReintentar={() => void consulta.refetch()}
            reintentando={consulta.isFetching}
          />
        )}

        {detalle && (
          <>
            {/* Datos generales: fechas, cliente y destino. */}
            <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-gray-500">Fecha</dt>
              <dd className="tabular-nums">{formatearFecha(detalle.factura.fecha)}</dd>
              <dt className="text-gray-500">Requerida</dt>
              <dd className="tabular-nums">{formatearFecha(detalle.factura.fechaRequerida)}</dd>
              <dt className="text-gray-500">Enviada</dt>
              <dd className="tabular-nums">
                {detalle.factura.fechaEnvio ? formatearFecha(detalle.factura.fechaEnvio) : 'Pendiente de envío'}
              </dd>
              <dt className="text-gray-500">Cliente</dt>
              <dd className="break-words">
                {detalle.factura.cliente} <span className="text-gray-400">({detalle.factura.clienteId})</span>
              </dd>
              <dt className="text-gray-500">Enviar a</dt>
              <dd className="break-words">
                {detalle.factura.enviarA}, {detalle.factura.ciudad} ({detalle.factura.pais})
              </dd>
            </dl>

            {/* Líneas de la factura (order_details): una fila por producto. */}
            <table className="w-full text-sm">
              <caption className="sr-only">
                Líneas de la factura {orderId}: {detalle.lineas.length}
              </caption>
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th scope="col" className="py-2 pr-2">
                    Producto <span className="normal-case tracking-normal text-gray-400">({detalle.lineas.length})</span>
                  </th>
                  <th scope="col" className="w-px whitespace-nowrap px-2 py-2 text-right max-[399px]:hidden">Precio</th>
                  <th scope="col" className="w-px whitespace-nowrap px-2 py-2 text-right max-[399px]:hidden">Cant.</th>
                  <th scope="col" className="w-px whitespace-nowrap px-2 py-2 text-right max-[399px]:hidden">Desc.</th>
                  <th scope="col" className="w-px whitespace-nowrap py-2 pl-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {detalle.lineas.map((l) => (
                  <tr key={l.productId} className="border-b border-gray-100 align-top">
                    <td className="break-words py-1.5 pr-2">
                      {l.producto}
                      {/* En pantallas muy estrechas (< 400 px) precio, cantidad y descuento van debajo del producto. */}
                      <span className="block text-xs tabular-nums text-gray-500 min-[400px]:hidden">
                        {formatearMonto(l.precioUnitario)} × {l.cantidad} · desc. {formatearDescuento(l.descuento)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums max-[399px]:hidden">
                      {formatearMonto(l.precioUnitario)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums max-[399px]:hidden">{l.cantidad}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-gray-600 max-[399px]:hidden">
                      {formatearDescuento(l.descuento)}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums">{formatearMonto(l.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>

      {/* Pie fijo con el total de las líneas y el flete (que se muestra aparte, no se suma). */}
      {detalle && (
        <footer className="border-t border-gray-200 px-4 py-3 text-sm">
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            <dt className="font-semibold text-gray-900">Total</dt>
            <dd className="text-right font-semibold tabular-nums text-gray-900">{formatearMonto(detalle.totalLineas)}</dd>
            <dt className="text-gray-600">Flete (aparte)</dt>
            <dd className="text-right tabular-nums text-gray-600">{formatearMonto(detalle.factura.flete)}</dd>
          </dl>
        </footer>
      )}
    </aside>
  )
}
