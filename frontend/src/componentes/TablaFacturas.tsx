import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { listarFacturas } from '../api/facturas'
import { contarFacturas, formatearFecha, formatearMonto } from '../utilidades/formato'
import { BotonRecargar } from './BotonRecargar'
import { EstadoError } from './EstadoError'
import { InsigniaOrigen } from './InsigniaOrigen'

// Facturas por página (el servicio admite de 1 a 100).
const TAMANO_PAGINA = 20

interface Props {
  /** Factura abierta en el detalle, para resaltar su fila. */
  facturaElegida: number | null
  /** Se llama al elegir una fila (clic, Enter o espacio). */
  onElegir: (orderId: number) => void
}

// Filas grises del mismo alto que las reales mientras llega la primera respuesta (sin animación).
function FilasCargando() {
  return (
    <div aria-hidden="true" className="flex flex-col">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex h-[33px] items-center gap-4 border-b border-gray-100 px-2">
          <span className="h-3 w-12 rounded bg-gray-200" />
          <span className="hidden h-3 w-20 rounded bg-gray-200 sm:block" />
          <span className="h-3 flex-1 rounded bg-gray-200" />
          <span className="h-3 w-16 rounded bg-gray-200" />
        </div>
      ))}
    </div>
  )
}

// Tabla de facturas: paginación de 20 en 20, búsqueda con Enter o "Buscar", un botón "Recargar"
// e insignia con el origen y el tiempo de la última petición.
// En pantallas estrechas se ocultan País y Flete, y la fecha pasa debajo del cliente: N.º, Cliente y Total
// siempre caben sin desplazamiento lateral.
export function TablaFacturas({ facturaElegida, onElegir }: Props) {
  // Página actual.
  const [pagina, setPagina] = useState(1)
  // Lo que el usuario va escribiendo en la caja de búsqueda.
  const [texto, setTexto] = useState('')
  // La búsqueda ya enviada (la que se usa en la consulta).
  const [buscar, setBuscar] = useState('')

  // Pide GET /api/facturas. Cada vez que cambia la página o la búsqueda, cambia la clave y se pide de nuevo.
  const consulta = useQuery({
    queryKey: ['facturas', pagina, TAMANO_PAGINA, buscar],
    queryFn: () => listarFacturas(pagina, TAMANO_PAGINA, buscar),
  })

  // Datos de la página y número total de páginas (al menos 1).
  const lista = consulta.data?.datos
  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / TAMANO_PAGINA)) : 1

  // La búsqueda solo se ejecuta al enviar el formulario (Enter o botón), nunca al teclear.
  function enviarBusqueda(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setPagina(1)
    setBuscar(texto.trim())
  }

  /** Quita el filtro y vuelve a la página 1. */
  function limpiarBusqueda() {
    setTexto('')
    setBuscar('')
    setPagina(1)
  }

  /** Con teclado: Enter o espacio sobre una fila la abren, igual que un clic. */
  function teclaEnFila(evento: KeyboardEvent<HTMLTableRowElement>, orderId: number) {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault()
      onElegir(orderId)
    }
  }

  // Clases comunes de los botones blancos (Limpiar, Anterior, Siguiente).
  const botonSecundario =
    'rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <section
      aria-labelledby="titulo-facturas"
      className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200"
    >
      {/* Cabecera: título, insignia de origen y Recargar. */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="titulo-facturas" className="text-lg font-semibold text-gray-900">
            Facturas
          </h2>
          <p className="text-xs text-gray-500">Origen y tiempo de la última consulta</p>
        </div>
        <div className="flex items-center gap-2">
          {consulta.data && <InsigniaOrigen origen={consulta.data.origen} ms={consulta.data.ms} />}
          <BotonRecargar onClick={() => void consulta.refetch()} cargando={consulta.isFetching} />
        </div>
      </div>

      {/* Buscador: máximo 100 caracteres, igual que el límite del servicio. */}
      <form onSubmit={enviarBusqueda} role="search" className="flex flex-wrap gap-2">
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={100}
          placeholder="Cliente o N.º de orden"
          aria-label="Buscar por cliente o número de orden"
          className="min-w-0 flex-1 basis-48 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Buscar
        </button>
        {/* Sin resultados, el botón "Limpiar búsqueda" del aviso hace lo mismo: no se repite aquí. */}
        {buscar && lista?.datos.length !== 0 && (
          <button type="button" onClick={limpiarBusqueda} className={botonSecundario}>
            Limpiar
          </button>
        )}
      </form>

      {/* Estados: cargando, error, sin resultados o la tabla con datos. */}
      {consulta.isPending && <FilasCargando />}

      {consulta.isError && (
        <EstadoError
          mensaje={consulta.error.message}
          onReintentar={() => void consulta.refetch()}
          reintentando={consulta.isFetching}
        />
      )}

      {lista && lista.datos.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-gray-50 px-4 py-10 text-center ring-1 ring-gray-200">
          <p className="text-sm font-medium text-gray-800">
            {buscar ? (
              <>
                Sin resultados para <span className="break-all">«{buscar}»</span>
              </>
            ) : (
              'No hay facturas en esta página'
            )}
          </p>
          <p className="text-xs text-gray-500">Busca por parte del nombre del cliente o por el número exacto de la orden.</p>
          {buscar && (
            <button type="button" onClick={limpiarBusqueda} className={botonSecundario}>
              Limpiar búsqueda
            </button>
          )}
        </div>
      )}

      {lista && lista.datos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Facturas de Northwind. Pulsa una fila para ver su detalle.</caption>
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th scope="col" className="w-16 px-2 py-2 text-right">N.º</th>
                <th scope="col" className="hidden w-28 px-2 py-2 sm:table-cell">Fecha</th>
                <th scope="col" className="px-2 py-2">Cliente</th>
                <th scope="col" className="hidden px-2 py-2 md:table-cell">País</th>
                <th scope="col" className="hidden w-24 px-2 py-2 text-right sm:table-cell">Flete</th>
                <th scope="col" className="w-28 px-2 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {/* Una fila por factura; la elegida se resalta en azul. */}
              {lista.datos.map((f) => {
                const elegida = f.orderId === facturaElegida
                return (
                  <tr
                    key={f.orderId}
                    tabIndex={0}
                    aria-selected={elegida}
                    aria-label={`Factura ${f.orderId}, ver detalle`}
                    onClick={() => onElegir(f.orderId)}
                    onKeyDown={(e) => teclaEnFila(e, f.orderId)}
                    className={`cursor-pointer border-b border-gray-100 align-top transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 ${
                      elegida ? 'bg-blue-50 shadow-[inset_3px_0_0_var(--color-blue-600)]' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className={`px-2 py-1.5 text-right tabular-nums ${elegida ? 'font-semibold text-blue-800' : 'text-gray-700'}`}>
                      {f.orderId}
                    </td>
                    <td className="hidden whitespace-nowrap px-2 py-1.5 tabular-nums text-gray-700 sm:table-cell">
                      {formatearFecha(f.fecha)}
                    </td>
                    <td className="px-2 py-1.5">
                      <span className={`block break-words ${elegida ? 'font-semibold text-gray-900' : 'text-gray-900'}`}>
                        {f.cliente}
                      </span>
                      <span className="block text-xs tabular-nums text-gray-500 sm:hidden">
                        {formatearFecha(f.fecha)} · {f.pais}
                      </span>
                    </td>
                    <td className="hidden px-2 py-1.5 text-gray-700 md:table-cell">{f.pais}</td>
                    <td className="hidden whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-gray-700 sm:table-cell">
                      {formatearMonto(f.flete)}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right font-medium tabular-nums text-gray-900">
                      {formatearMonto(f.total)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {lista && lista.datos.length > 0 && (
        // Paginación: Anterior / "Página X de Y · N facturas" / Siguiente. Desactivados en los extremos o mientras carga.
        <nav aria-label="Paginación" className="flex items-center justify-between gap-2 text-sm text-gray-600">
          <button
            type="button"
            onClick={() => setPagina((p) => p - 1)}
            disabled={pagina <= 1 || consulta.isFetching}
            className={botonSecundario}
          >
            Anterior
          </button>
          <span className="text-center tabular-nums">
            Página {pagina} de {totalPaginas}
            <span className="hidden sm:inline"> · </span>
            <span className="block sm:inline">{contarFacturas(lista.total)}</span>
          </span>
          <button
            type="button"
            onClick={() => setPagina((p) => p + 1)}
            disabled={pagina >= totalPaginas || consulta.isFetching}
            className={botonSecundario}
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
  )
}
