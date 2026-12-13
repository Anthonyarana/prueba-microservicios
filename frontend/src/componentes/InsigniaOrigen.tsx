import type { Origen } from '../tipos/facturas'

// Insignia que indica de dónde vino el dato y cuánto tardó.
// Sin rojo: en la franja de estado el rojo significa "caído".
const estilos: Record<Origen, { texto: string; clases: string }> = {
  redis: { texto: 'Redis', clases: 'bg-orange-100 text-orange-800 ring-orange-300' },
  postgres: { texto: 'PostgreSQL', clases: 'bg-blue-100 text-blue-800 ring-blue-300' },
}

interface Props {
  /** 'redis' o 'postgres' (cabecera X-Origen-Dato). */
  origen: Origen
  /** Milisegundos (cabecera X-Tiempo-Ms). */
  ms: number
}

// Muestra, por ejemplo, "Redis · 12 ms" (naranja) o "PostgreSQL · 150 ms" (azul).
export function InsigniaOrigen({ origen, ms }: Props) {
  // Texto y colores según el origen.
  const { texto, clases } = estilos[origen]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${clases}`}
      title="Origen del dato y tiempo de respuesta del servicio"
    >
      {texto} · {ms} ms
    </span>
  )
}
