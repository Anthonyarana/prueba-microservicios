interface Props {
  /** Mensaje del error (ya en español, viene de api/cliente.ts). */
  mensaje: string
  /** Vuelve a lanzar la consulta. */
  onReintentar: () => void
  /** true mientras se reintenta. */
  reintentando: boolean
  /** Microservicio que dio el error (hay 2): facturas-service por defecto. */
  servicio?: string
}

// Estado de error de un bloque (tabla o detalle) cuando la API no responde o devuelve un error.
export function EstadoError({ mensaje, onReintentar, reintentando, servicio = 'facturas-service' }: Props) {
  return (
    // role="alert": los lectores de pantalla anuncian el error en cuanto aparece.
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg bg-red-50 px-4 py-8 text-center ring-1 ring-red-200">
      <p className="text-sm font-medium text-red-800">{mensaje}</p>
      <p className="text-xs text-red-700">Comprueba que {servicio} esté en marcha y vuelve a intentarlo.</p>
      <button
        type="button"
        onClick={onReintentar}
        disabled={reintentando}
        className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50"
      >
        {reintentando ? 'Reintentando…' : 'Reintentar'}
      </button>
    </div>
  )
}
