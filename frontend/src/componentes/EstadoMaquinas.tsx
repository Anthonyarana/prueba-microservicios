import { useQuery } from '@tanstack/react-query'
import { hostApi } from '../api/cliente'
import { salud } from '../api/facturas'

interface Maquina {
  nombre: string
  /** Papel en la arquitectura de 4 máquinas. */
  rol: string
  /** host:puerto real que se está usando (nunca escrito en el código: sale de VITE_API_URL y de /salud). */
  direccion: string
  detalle: string
  /** null = todavía comprobando. */
  ok: boolean | null
}

function Indicador({ nombre, rol, direccion, detalle, ok }: Maquina) {
  const punto = ok === null ? 'bg-gray-300' : ok ? 'bg-green-500' : 'bg-red-500'
  const estado = ok === null ? 'comprobando' : ok ? 'en línea' : 'sin respuesta'
  return (
    <li
      className={`flex min-w-0 flex-col gap-0.5 rounded-lg bg-white px-3 py-2 ring-1 ${ok === false ? 'ring-red-200' : 'ring-gray-200'}`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${punto}`} aria-hidden="true" />
        <span className="text-sm font-semibold text-gray-900">{nombre}</span>
        <span className="whitespace-nowrap rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600">
          {rol}
        </span>
        <span className="sr-only">{estado}</span>
      </div>
      <span className="truncate font-mono text-xs text-gray-600" title={direccion}>
        {direccion}
      </span>
      <span className={`text-xs tabular-nums ${ok === false ? 'font-medium text-red-700' : 'text-gray-500'}`}>
        {detalle}
      </span>
    </li>
  )
}

const ms = (valor: number | null) => (valor === null ? 'sin respuesta' : `${valor} ms`)

// Franja con el estado de las 4 máquinas, a partir de GET /api/facturas/salud (cada 5 s).
// En el Entregable 1 (entorno "host") no se consulta /api/gateway/salud: el gateway solo existe en la VM 1.
export function EstadoMaquinas() {
  const consulta = useQuery({
    queryKey: ['salud'],
    queryFn: salud,
    refetchInterval: 5000,
  })

  const s = consulta.data?.datos
  const cargando = consulta.isPending
  // Si /salud no responde, la API está caída y no se sabe nada de Redis ni de PostgreSQL.
  const sinApi = !s && !cargando
  const desconocido = cargando ? '…' : 'sin respuesta'

  const maquinas: Maquina[] = [
    { nombre: 'Host', rol: 'Frontend', direccion: window.location.host, detalle: 'este navegador', ok: true },
    {
      nombre: 'API',
      rol: 'VM 1',
      direccion: hostApi,
      detalle: s && consulta.data ? ms(consulta.data.ms) : desconocido,
      ok: s ? true : sinApi ? false : null,
    },
    {
      nombre: 'Redis',
      rol: 'VM 2',
      direccion: s?.redis.host ?? '—',
      detalle: s ? (s.redis.ok ? ms(s.redis.ms) : 'caído') : desconocido,
      ok: s ? s.redis.ok : sinApi ? false : null,
    },
    {
      nombre: 'PostgreSQL',
      rol: 'VM 3',
      direccion: s?.postgres.host ?? '—',
      detalle: s
        ? s.postgres.ok
          ? `${ms(s.postgres.ms)} · ${(s.postgres.facturas ?? 0).toLocaleString('es-EC')} facturas`
          : 'caído'
        : desconocido,
      ok: s ? s.postgres.ok : sinApi ? false : null,
    },
  ]

  return (
    <section aria-label="Estado de las máquinas" className="rounded-xl bg-gray-100 p-3 ring-1 ring-gray-200">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-gray-500">
        <span className="font-medium uppercase tracking-wide text-gray-600">Estado de las máquinas</span>
        <span>
          {sinApi ? 'Sin conexión con el servicio' : s ? `Entorno: ${s.entorno}` : 'Comprobando…'} · se actualiza cada 5 s
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {maquinas.map((m) => (
          <Indicador key={m.nombre} {...m} />
        ))}
      </ul>
    </section>
  )
}
