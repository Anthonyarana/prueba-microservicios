// Propiedades: qué hacer al pulsar y si la consulta está en curso.
interface Props {
  /** Vuelve a pedir los datos al servicio. */
  onClick: () => void
  /** true mientras se espera la respuesta: el botón se desactiva. */
  cargando: boolean
}

// Único botón "Recargar" de cada bloque. Mientras consulta muestra "Recargando…" con el mismo ancho,
// así la insignia y el resto de la cabecera no se mueven.
export function BotonRecargar({ onClick, cargando }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={cargando}
      aria-busy={cargando}
      className="min-w-[7.5rem] rounded-lg bg-gray-800 px-3 py-1.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:bg-gray-500"
    >
      {cargando ? 'Recargando…' : 'Recargar'}
    </button>
  )
}
