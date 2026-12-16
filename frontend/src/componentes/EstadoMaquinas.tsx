// Franja "Estado de las máquinas": muestra si responden el host, los 2 microservicios de la VM 1,
// Redis (VM 2) y PostgreSQL (VM 3). La tarjeta Facturas muestra además la comunicación interna facturas → detalle.
import { useQuery } from '@tanstack/react-query'
import { hostDe } from '../api/cliente'
import { saludDetalle } from '../api/detalle-facturas'
import { saludFacturas } from '../api/facturas'
import type { EstadoConexion } from '../tipos/facturas'

/** Datos de una tarjeta de la franja. */
interface Maquina {
  /** Host, Facturas, Detalle, Redis o PostgreSQL. */
  nombre: string
  /** Papel en la arquitectura de 4 máquinas. */
  rol: string
  /** host:puerto real que se está usando (nunca escrito en el código: sale de las variables VITE_API_* y de /salud). */
  direccion: string
  /** Tiempo de respuesta, número de facturas o "caído". */
  detalle: string
  /** null = todavía comprobando. */
  ok: boolean | null
  /** Línea extra con su propio punto de color (en Facturas: la llamada interna a detalle-facturas-service). */
  extra?: { texto: string; ok: boolean; titulo: string }
}

/** Tarjeta de una máquina: punto de color, nombre, rol, dirección y detalle. */
function Indicador({ nombre, rol, direccion, detalle, ok, extra }: Maquina) {
  // Color del punto y texto para lectores de pantalla: gris = comprobando, verde = en línea, rojo = sin respuesta.
  const punto = ok === null ? 'bg-gray-300' : ok ? 'bg-green-500' : 'bg-red-500'
  const estado = ok === null ? 'comprobando' : ok ? 'en línea' : 'sin respuesta'
  return (
    <li
      className={`flex min-w-0 flex-col gap-0.5 rounded-lg bg-white px-3 py-2 ring-1 max-sm:last:col-span-2 ${ok === false ? 'ring-red-200' : 'ring-gray-200'}`}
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
      {extra && (
        <span
          className={`flex items-center gap-1.5 text-xs tabular-nums ${extra.ok ? 'text-gray-500' : 'font-medium text-red-700'}`}
          title={extra.titulo}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${extra.ok ? 'bg-green-500' : 'bg-red-500'}`}
            aria-hidden="true"
          />
          {extra.texto}
        </span>
      )}
    </li>
  )
}

/** 12 → "12 ms"; null → "sin respuesta". */
const ms = (valor: number | null) => (valor === null ? 'sin respuesta' : `${valor} ms`)

/** 2155 → "2.155". */
const numero = (valor: number | null) => (valor ?? 0).toLocaleString('es-EC')

// Franja con el estado de las máquinas, a partir del /salud de cada microservicio (cada 5 s).
// Redis y PostgreSQL los ven los 2 microservicios: basta con que uno responda para saber cómo están.
// En el Entregable 1 (entorno "host") no se consulta /api/gateway/salud: el gateway solo existe en la VM 1.
export function EstadoMaquinas() {
  // Se vuelve a preguntar cada 5 s: si se apaga un servicio, Redis o PostgreSQL, la franja cambia sola.
  const facturas = useQuery({ queryKey: ['salud', 'facturas'], queryFn: saludFacturas, refetchInterval: 5000 })
  const detalle = useQuery({ queryKey: ['salud', 'detalle'], queryFn: saludDetalle, refetchInterval: 5000 })

  // Última respuesta de cada /salud (undefined si aún no llegó o si la última consulta falló:
  // TanStack Query conserva la respuesta anterior, pero un servicio que ya no responde debe verse en rojo).
  const sf = facturas.isError ? undefined : facturas.data?.datos
  const sd = detalle.isError ? undefined : detalle.data?.datos
  // Mientras ninguno ha respondido todavía, todo está "comprobando".
  const cargando = facturas.isPending && detalle.isPending
  // Si no responde ningún microservicio, no se sabe nada de Redis ni de PostgreSQL.
  const sinServicios = !sf && !sd && !cargando
  const desconocido = cargando ? '…' : 'sin respuesta'

  /** Estado de un microservicio: verde si su /salud respondió. */
  function servicio(nombre: string, datos: unknown, consulta: typeof facturas | typeof detalle, url: string): Maquina {
    const pendiente = consulta.isPending
    return {
      nombre,
      rol: 'VM 1',
      direccion: url,
      detalle: datos && consulta.data ? ms(consulta.data.ms) : pendiente ? '…' : 'sin respuesta',
      ok: datos ? true : pendiente ? null : false,
    }
  }

  /** Une lo que dicen los 2 microservicios de Redis o de PostgreSQL: está bien solo si todos los que responden lo ven bien. */
  function unir(estados: (EstadoConexion | undefined)[]) {
    const vistos = estados.filter((e): e is EstadoConexion => e !== undefined)
    const primero = vistos[0]
    return {
      direccion: primero?.host ?? '—',
      ms: primero?.ms ?? null,
      ok: vistos.length > 0 ? vistos.every((e) => e.ok) : sinServicios ? false : null,
      hayDatos: vistos.length > 0,
    }
  }
  const redis = unir([sf?.redis, sd?.redis])
  const postgres = unir([sf?.postgres, sd?.postgres])
  // Recuentos de PostgreSQL: facturas (orders) según el microservicio 1 y líneas (order_details) según el 2.
  const recuentos = [sf && `${numero(sf.postgres.facturas)} facturas`, sd && `${numero(sd.postgres.lineas)} líneas`]
    .filter(Boolean)
    .join(' · ')

  // Tarjeta Facturas + su comunicación interna con detalle-facturas-service (según su /salud: la llamada va
  // directa a DETALLE_FACTURAS_URL, sin Nginx). Es distinta de la tarjeta "Detalle", que es lo que ve el navegador
  // a través del gateway. Si facturas-service no responde, no se sabe nada de su comunicación: no se muestra.
  const tarjetaFacturas: Maquina = {
    ...servicio('Facturas', sf, facturas, hostDe('facturas')),
    extra: sf && {
      texto: sf.detalle.ok ? `→ Detalle (interna) · ${ms(sf.detalle.ms)}` : '→ Detalle (interna) · sin respuesta',
      ok: sf.detalle.ok,
      titulo: `facturas-service llama a detalle-facturas-service en ${sf.detalle.host}, sin pasar por Nginx`,
    },
  }

  // Las 5 tarjetas. Host siempre está en línea (es este navegador).
  const maquinas: Maquina[] = [
    { nombre: 'Host', rol: 'Frontend', direccion: window.location.host, detalle: 'este navegador', ok: true },
    tarjetaFacturas,
    servicio('Detalle', sd, detalle, hostDe('detalle')),
    {
      nombre: 'Redis',
      rol: 'VM 2',
      direccion: redis.direccion,
      detalle: redis.hayDatos ? (redis.ok ? ms(redis.ms) : 'caído') : desconocido,
      ok: redis.ok,
    },
    {
      nombre: 'PostgreSQL',
      rol: 'VM 3',
      direccion: postgres.direccion,
      detalle: postgres.hayDatos ? (postgres.ok ? `${ms(postgres.ms)} · ${recuentos}` : 'caído') : desconocido,
      ok: postgres.ok,
    },
  ]

  return (
    <section aria-label="Estado de las máquinas" className="rounded-xl bg-gray-100 p-3 ring-1 ring-gray-200">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-gray-500">
        <span className="font-medium uppercase tracking-wide text-gray-600">Estado de las máquinas</span>
        <span>
          {sinServicios
            ? 'Sin conexión con los servicios'
            : sf || sd
              ? `Entorno: ${sf?.entorno ?? sd?.entorno}`
              : 'Comprobando…'}{' '}
          · se actualiza cada 5 s
        </span>
      </div>
      {/* 2 columnas en móvil (la última tarjeta, PostgreSQL, ocupa la fila entera), 3 en tableta y 5 en escritorio. */}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {maquinas.map((m) => (
          <Indicador key={m.nombre} {...m} />
        ))}
      </ul>
    </section>
  )
}
