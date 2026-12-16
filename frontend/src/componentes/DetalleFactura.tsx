import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { obtenerFactura } from '../api/facturas'
import { formatearDescuento, formatearFecha, formatearMonto } from '../utilidades/formato'
import { AvisoLineas } from './AvisoLineas'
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

/**
 * Insignia gris (sin origen): "Cabecera · …" mientras carga, "Líneas · no disponibles" si el detalle falló
 * y "Llamada interna · N ms" con lo que tardó facturas-service en hablar con detalle-facturas-service.
 */
function InsigniaNeutra({ texto, titulo }: { texto: string; titulo?: string }) {
  return (
    <span
      className="inline-flex items-center rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600 ring-1 ring-gray-200"
      title={titulo}
    >
      {texto}
    </span>
  )
}

// Detalle de la factura elegida. UNA sola petición: GET /api/facturas/:id a facturas-service, que devuelve
// la factura completa. Los datos vienen de los 2 microservicios, pero el que los junta es facturas-service:
// - Cabecera (fechas, cliente, destino, flete) → la lee facturas-service (orders).
// - Líneas (productos y total) → facturas-service se las pide a detalle-facturas-service dentro de la VM 1.
// Cada parte tiene su insignia (una puede venir de Redis y la otra de PostgreSQL). Si el detalle falló, la
// cabecera se ve igual y en lugar de las líneas aparece el motivo.
// - Escritorio (lg): panel lateral fijo al desplazar la página; las líneas se desplazan dentro del panel y la
//   cabecera (con Recargar) y los totales quedan siempre a la vista.
// - Móvil: hoja a pantalla completa, con Cerrar arriba. Escape también la cierra.
export function DetalleFactura({ orderId, apertura, onCerrar }: Props) {
  // La clave incluye "apertura": cada apertura es una consulta nueva.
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

  // Factura completa (undefined mientras carga o si hubo error).
  // Si la última consulta falló no se muestran los datos anteriores: se vería como si el servicio respondiera.
  const completa = consulta.isError ? undefined : consulta.data?.datos
  const factura = completa?.cabecera
  // Las líneas solo si llegaron; si no, `sinLineas` trae el motivo.
  const detalle = completa?.lineas.disponible ? completa.lineas : undefined
  const sinLineas = completa && !completa.lineas.disponible ? completa.lineas : undefined

  /** Recargar = volver a pedir la factura completa. */
  function recargar() {
    void consulta.refetch()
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
            <BotonRecargar onClick={recargar} cargando={consulta.isFetching} />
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
        {/* 3 insignias, tal como las informa la respuesta completa:
            - Cabecera: origen y tiempo (facturas-service).
            - Líneas: origen y tiempo que informó detalle-facturas-service, o "no disponibles".
            - Llamada interna: lo que duró la petición de facturas-service a detalle-facturas-service. */}
        <div className="flex flex-wrap items-center gap-2" aria-label="Origen y tiempo de la última consulta">
          {completa ? (
            <>
              <InsigniaOrigen etiqueta="Cabecera" origen={completa.origenCabecera} ms={completa.msCabecera} />
              {detalle ? (
                <InsigniaOrigen etiqueta="Líneas" origen={detalle.origen} ms={detalle.ms} />
              ) : (
                <InsigniaNeutra texto="Líneas · no disponibles" titulo={sinLineas?.mensaje} />
              )}
              <InsigniaNeutra
                texto={`Llamada interna · ${completa.llamada.ms} ms`}
                titulo={`facturas-service → detalle-facturas-service: ${completa.llamada.ruta} (${completa.llamada.estado ?? 'sin respuesta'})`}
              />
            </>
          ) : (
            !consulta.isError && (
              <>
                <InsigniaNeutra texto="Cabecera · …" />
                <InsigniaNeutra texto="Líneas · …" />
              </>
            )
          )}
        </div>
      </header>

      {/* Cuerpo desplazable: cada bloque muestra cargando, error o sus datos por separado. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {/* Mientras llega la factura: esqueleto de la cabecera y de las líneas. */}
        {consulta.isPending && (
          <>
            <Esqueleto filas={3} />
            <Esqueleto filas={4} />
          </>
        )}
        {/* Error de la petición (400, 404, 500 o facturas-service sin respuesta): no hay nada que mostrar. */}
        {consulta.isError && (
          <EstadoError
            mensaje={consulta.error.message}
            onReintentar={() => void consulta.refetch()}
            reintentando={consulta.isFetching}
            servicio="facturas-service"
          />
        )}
        {/* Bloque 1: cabecera (orders, facturas-service). */}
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

        {/* Bloque 2: líneas (order_details, pedidas por facturas-service a detalle-facturas-service). */}
        {/* Si no llegaron, aviso con el motivo y "Reintentar" (vuelve a pedir la factura completa). */}
        {sinLineas && (
          <AvisoLineas
            motivo={sinLineas.motivo}
            mensaje={sinLineas.mensaje}
            onReintentar={recargar}
            reintentando={consulta.isFetching}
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
