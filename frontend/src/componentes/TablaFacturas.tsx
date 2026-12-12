import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { listarFacturas } from '../api/facturas'
import { formatearFecha, formatearMonto } from '../utilidades/formato'
import { EstadoError } from './EstadoError'
import { InsigniaOrigen } from './InsigniaOrigen'

const TAMANO_PAGINA = 20

interface Props {
  facturaElegida: number | null
  onElegir: (orderId: number) => void
}

// Tabla de facturas: paginación de 20 en 20, búsqueda con Enter o "Buscar", botón "Recargar"
// e insignia con el origen y el tiempo de la última petición.
export function TablaFacturas({ facturaElegida, onElegir }: Props) {
  const [pagina, setPagina] = useState(1)
  const [texto, setTexto] = useState('')
  const [buscar, setBuscar] = useState('')

  const consulta = useQuery({
    queryKey: ['facturas', pagina, TAMANO_PAGINA, buscar],
    queryFn: () => listarFacturas(pagina, TAMANO_PAGINA, buscar),
  })

  const lista = consulta.data?.datos
  const totalPaginas = lista ? Math.max(1, Math.ceil(lista.total / TAMANO_PAGINA)) : 1

  // La búsqueda solo se ejecuta al enviar el formulario (Enter o botón), nunca al teclear.
  function enviarBusqueda(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setPagina(1)
    setBuscar(texto.trim())
  }

  function limpiarBusqueda() {
    setTexto('')
    setBuscar('')
    setPagina(1)
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-gray-800">Facturas</h2>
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
        </div>
      </div>

      <form onSubmit={enviarBusqueda} className="flex flex-wrap gap-2">
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={100}
          placeholder="Buscar por cliente o número de orden"
          aria-label="Buscar por cliente o número de orden"
          className="min-w-60 flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
        />
        <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500">
          Buscar
        </button>
        {buscar && (
          <button
            type="button"
            onClick={limpiarBusqueda}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          >
            Limpiar
          </button>
        )}
      </form>

      {consulta.isPending && <p className="py-8 text-center text-sm text-gray-500">Cargando…</p>}

      {consulta.isError && (
        <EstadoError
          mensaje={consulta.error.message}
          onReintentar={() => void consulta.refetch()}
          reintentando={consulta.isFetching}
        />
      )}

      {lista && lista.datos.length === 0 && (
        <p className="py-8 text-center text-sm text-gray-500">No hay facturas que coincidan</p>
      )}

      {lista && lista.datos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="px-2 py-2">N.º</th>
                <th className="px-2 py-2">Fecha</th>
                <th className="px-2 py-2">Cliente</th>
                <th className="px-2 py-2">País</th>
                <th className="px-2 py-2 text-right">Flete</th>
                <th className="px-2 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {lista.datos.map((f) => (
                <tr
                  key={f.orderId}
                  onClick={() => onElegir(f.orderId)}
                  className={`cursor-pointer border-b border-gray-100 hover:bg-blue-50 ${
                    f.orderId === facturaElegida ? 'bg-blue-100 font-medium' : ''
                  }`}
                >
                  <td className="px-2 py-1.5 tabular-nums">{f.orderId}</td>
                  <td className="px-2 py-1.5 tabular-nums">{formatearFecha(f.fecha)}</td>
                  <td className="px-2 py-1.5">{f.cliente}</td>
                  <td className="px-2 py-1.5">{f.pais}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{formatearMonto(f.flete)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{formatearMonto(f.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lista && (
        <div className="flex items-center justify-between text-sm text-gray-600">
          <button
            type="button"
            onClick={() => setPagina((p) => p - 1)}
            disabled={pagina <= 1 || consulta.isFetching}
            className="rounded-lg border border-gray-300 px-3 py-1 hover:bg-gray-50 disabled:opacity-40"
          >
            Anterior
          </button>
          <span>
            Página {pagina} de {totalPaginas} · {lista.total} facturas
          </span>
          <button
            type="button"
            onClick={() => setPagina((p) => p + 1)}
            disabled={pagina >= totalPaginas || consulta.isFetching}
            className="rounded-lg border border-gray-300 px-3 py-1 hover:bg-gray-50 disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      )}
    </section>
  )
}
