import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { obtenerLineas } from '../api/detalle-facturas'
import { obtenerCabecera } from '../api/facturas'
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

/** Barras grises mientras llega la primera respuesta de un bloque. */
function Esqueleto({ filas }: { filas: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2 py-2">
      {Array.from({ length: filas }, (_, i) => (
        <span key={i} className="h-3 rounded bg-gray-200" />
      ))}
    </div>
  )
}

/** Hueco gris del tamaño de una insignia, mientras su consulta no ha respondido. */
function InsigniaPendiente({ etiqueta }: { etiqueta: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-500 ring-1 ring-gray-200">
      {etiqueta} · …
    </span>
  )
}

// Detalle de la factura elegida. Junta en pantalla los datos de los 2 microservicios:
// - Cabecera (fechas, cliente, destino, flete) → facturas-service, GET /api/facturas/:id
// - Líneas (productos y total)                → detalle-facturas-service, GET /api/detalle-facturas/:id
// Las 2 peticiones salen a la vez y cada una tiene su insignia: una puede venir de Redis y la otra de PostgreSQL.
// - Escritorio (lg): panel lateral fijo al desplazar la página; las líneas se desplazan dentro del panel y la
//   cabecera (con Recargar) y los totales quedan siempre a la vista.
// - Móvil: hoja a pantalla completa, con Cerrar arriba. Escape también la cierra.
export function DetalleFactura({ orderId, apertura, onCerrar }: Props) {
  // La clave incluye "apertura": cada apertura es una consulta nueva.
  const cabecera = useQuery({
    queryKey: ['factura-cabecera', orderId, apertura],
    queryFn: () => obtenerCabecera(orderId),
  })
  const lineas = useQuery({
    queryKey: ['factura-lineas', orderId, apertura],
    queryFn: () => obtenerLineas(orderId),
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

  // Datos de cada microservicio (undefined mientras carga o si hubo error).
  // Si la última consulta falló no se muestran los datos anteriores: se vería como si el servicio respondiera.
  const factura = cabecera.isError ? undefined : cabecera.data?.datos
  const detalle = lineas.isError ? undefined : lineas.data?.datos

  /** Recargar = volver a pedir las 2 cosas a la vez. */
  function recargar() {
    void cabecera.refetch()
    void lineas.refetch()
  }

  return (
    <aside
      key={apertura}
      aria-labelledby="titulo-detalle"
      className="animar-aparicion fixed inset-0 z-40 flex flex-col bg-white lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:max-h-[calc(100vh-2rem)] lg:w-[32rem] lg:shrink-0 lg:rounded-xl lg:shadow-sm lg:ring-1 lg:ring-gray-200 xl:w-[36rem]"
    >
      {/* Cabecera del panel: título, Recargar, Cerrar y las 2 insignias de origen. */}
      <header className="flex flex-col gap-2 border-b border-gray-100 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 id="titulo-detalle" className="text-lg font-semibold text-gray-900">
            Factura <span className="tabular-nums">{orderId}</span>
          </h2>
          <div className="flex items-center gap-2">
            <BotonRecargar onClick={recargar} cargando={cabecera.isFetching || lineas.isFetching} />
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
        </div>
        {/* Una insignia por microservicio: origen y tiempo de su última consulta. */}
        <div className="flex flex-wrap items-center gap-2" aria-label="Origen y tiempo de la última consulta">
          {cabecera.data && !cabecera.isError ? (
            <InsigniaOrigen etiqueta="Cabecera" origen={cabecera.data.origen} ms={cabecera.data.ms} />
          ) : (
            !cabecera.isError && <InsigniaPendiente etiqueta="Cabecera" />
          )}
          {lineas.data && !lineas.isError ? (
            <InsigniaOrigen etiqueta="Líneas" origen={lineas.data.origen} ms={lineas.data.ms} />
          ) : (
            !lineas.isError && <InsigniaPendiente etiqueta="Líneas" />
          )}
        </div>
      </header>

      {/* Cuerpo desplazable: cada bloque muestra cargando, error o sus datos por separado. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {/* Bloque 1: cabecera (facturas-service). */}
        {cabecera.isPending && <Esqueleto filas={3} />}
        {cabecera.isError && (
          <EstadoError
            mensaje={cabecera.error.message}
            onReintentar={() => void cabecera.refetch()}
            reintentando={cabecera.isFetching}
            servicio="facturas-service"
          />
        )}
        {factura && (
          <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-gray-500">Fecha</dt>
            <dd className="tabular-nums">{formatearFecha(factura.fecha)}</dd>
            <dt className="text-gray-500">Requerida</dt>
            <dd className="tabular-nums">{formatearFecha(factura.fechaRequerida)}</dd>
            <dt className="text-gray-500">Enviada</dt>
            <dd className="tabular-nums">
              {factura.fechaEnvio ? formatearFecha(factura.fechaEnvio) : 'Pendiente de envío'}
            </dd>
            <dt className="text-gray-500">Cliente</dt>
            <dd className="break-words">
              {factura.cliente} <span className="text-gray-400">({factura.clienteId})</span>
            </dd>
            <dt className="text-gray-500">Enviar a</dt>
            <dd className="break-words">
              {factura.enviarA}, {factura.ciudad} ({factura.pais})
            </dd>
          </dl>
        )}

        {/* Bloque 2: líneas (detalle-facturas-service), una fila por producto. */}
        {lineas.isPending && <Esqueleto filas={4} />}
        {lineas.isError && (
          <EstadoError
            mensaje={lineas.error.message}
            onReintentar={() => void lineas.refetch()}
            reintentando={lineas.isFetching}
            servicio="detalle-facturas-service"
          />
        )}
        {detalle && (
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
        )}
      </div>

      {/* Pie fijo: el total sale de las líneas (microservicio 2) y el flete de la cabecera (microservicio 1).
          El flete se muestra aparte, no se suma. Cada fila aparece cuando llega su dato. */}
      {(detalle || factura) && (
        <footer className="border-t border-gray-200 px-4 py-3 text-sm">
          <dl className="grid grid-cols-[1fr_auto] gap-y-1">
            {detalle && (
              <>
                <dt className="font-semibold text-gray-900">Total</dt>
                <dd className="text-right font-semibold tabular-nums text-gray-900">
                  {formatearMonto(detalle.totalLineas)}
                </dd>
              </>
            )}
            {factura && (
              <>
                <dt className="text-gray-600">Flete (aparte)</dt>
                <dd className="text-right tabular-nums text-gray-600">{formatearMonto(factura.flete)}</dd>
              </>
            )}
          </dl>
        </footer>
      )}
    </aside>
  )
}
