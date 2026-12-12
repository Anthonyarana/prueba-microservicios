import { useQuery } from '@tanstack/react-query'
import { salud, usarDatosDePrueba } from '../api/facturas'

interface Componente {
  nombre: string
  detalle: string
  ok: boolean | null // null = no aplica (datos de prueba)
}

function Indicador({ nombre, detalle, ok }: Componente) {
  const color = ok === null ? 'bg-gray-300' : ok ? 'bg-green-500' : 'bg-red-500'
  return (
    <div className="flex items-center gap-2 rounded-lg bg-white/70 px-3 py-1.5 ring-1 ring-gray-200">
      <span className={`h-2.5 w-2.5 rounded-full ${color}`} aria-hidden="true" />
      <span className="text-sm font-medium text-gray-800">{nombre}</span>
      <span className="text-xs text-gray-500">{detalle}</span>
    </div>
  )
}

const ms = (valor: number | null) => (valor === null ? 'sin respuesta' : `${valor} ms`)

// Franja con el estado de cada componente, a partir de GET /api/facturas/salud (cada 5 s).
// En el Entregable 1 (entorno "host") no se consulta /api/gateway/salud: el gateway solo existe en la VM 1.
export function EstadoMaquinas() {
  const consulta = useQuery({
    queryKey: ['salud'],
    queryFn: salud,
    refetchInterval: 5000,
  })

  let componentes: Componente[]
  let entorno: string

  if (usarDatosDePrueba) {
    entorno = 'Datos de prueba (sin servicio)'
    componentes = [
      { nombre: 'Host', detalle: 'frontend', ok: true },
      { nombre: 'API', detalle: 'no se usa', ok: null },
      { nombre: 'Redis', detalle: 'no se usa', ok: null },
      { nombre: 'PostgreSQL', detalle: 'no se usa', ok: null },
    ]
  } else if (consulta.data) {
    const s = consulta.data.datos
    entorno = `Entorno: ${s.entorno}`
    componentes = [
      { nombre: 'Host', detalle: 'frontend', ok: true },
      { nombre: 'API', detalle: ms(consulta.data.ms), ok: true },
      { nombre: 'Redis', detalle: s.redis.ok ? ms(s.redis.ms) : 'caído', ok: s.redis.ok },
      {
        nombre: 'PostgreSQL',
        detalle: s.postgres.ok ? `${ms(s.postgres.ms)} · ${s.postgres.facturas ?? 0} facturas` : 'caído',
        ok: s.postgres.ok,
      },
    ]
  } else {
    // Si /salud no responde, la API está caída y no se sabe nada de Redis ni de PostgreSQL.
    const cargando = consulta.isPending
    entorno = cargando ? 'Comprobando…' : 'Sin conexión con el servicio'
    componentes = [
      { nombre: 'Host', detalle: 'frontend', ok: true },
      { nombre: 'API', detalle: cargando ? '…' : 'sin respuesta', ok: cargando ? null : false },
      { nombre: 'Redis', detalle: cargando ? '…' : 'sin respuesta', ok: cargando ? null : false },
      { nombre: 'PostgreSQL', detalle: cargando ? '…' : 'sin respuesta', ok: cargando ? null : false },
    ]
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-gray-100 p-3 ring-1 ring-gray-200">
      {componentes.map((c) => (
        <Indicador key={c.nombre} {...c} />
      ))}
      <span className="ml-auto text-xs text-gray-500">{entorno} · se actualiza cada 5 s</span>
    </div>
  )
}
