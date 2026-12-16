// GET /api/facturas/salud: estado de Redis, PostgreSQL y detalle-facturas-service (el otro microservicio,
// visto desde aquí). Siempre 200 mientras la API esté viva: un detalle caído no cambia el estado propio.
import { Controller, Get, Header, Inject } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../config/configuracion.js';
import { DetalleClienteService } from '../detalle-cliente/detalle-cliente.service.js';
import { PostgresService } from '../postgres/postgres.service.js';
import { RedisService } from '../redis/redis.service.js';

// Tiempo máximo que se espera a cada componente antes de darlo por caído.
const LIMITE_MS = 1500;

/** Forma de la respuesta de /salud (el frontend la usa para pintar la franja de estado). */
export interface RespuestaSalud {
  servicio: string;
  entorno: string;
  redis: { ok: boolean; ms: number | null; host: string };
  postgres: { ok: boolean; ms: number | null; host: string; facturas: number | null };
  /** ¿Puede facturas-service comunicarse con detalle-facturas-service? (principio X). */
  detalle: { ok: boolean; ms: number | null; host: string };
}

/** Ejecuta la comprobación con un límite de tiempo y mide cuánto tardó. */
async function medir<T>(comprobar: () => Promise<T>): Promise<{ ok: boolean; ms: number | null; valor: T | null }> {
  const inicio = performance.now();
  let temporizador: NodeJS.Timeout | undefined;
  try {
    // Promesa que falla al pasar LIMITE_MS: compite con la comprobación real.
    const limite = new Promise<never>((_, rechazar) => {
      temporizador = setTimeout(() => rechazar(new Error('tiempo agotado')), LIMITE_MS);
    });
    // Gana la que termine primero: la comprobación (ok) o el límite (caído).
    const valor = await Promise.race([comprobar(), limite]);
    return { ok: true, ms: Math.round(performance.now() - inicio), valor };
  } catch {
    // Error o tiempo agotado: el componente se marca como no disponible.
    return { ok: false, ms: null, valor: null };
  } finally {
    // Se cancela el temporizador para no dejarlo vivo.
    clearTimeout(temporizador);
  }
}

@Controller()
export class SaludController {
  constructor(
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(PostgresService) private readonly pg: PostgresService,
    @Inject(CONFIGURACION) private readonly config: Configuracion,
    @Inject(DetalleClienteService) private readonly detalleCliente: DetalleClienteService,
  ) {}

  @Get('salud')
  // no-store: el navegador nunca debe guardar esta respuesta; el estado se consulta en vivo.
  @Header('Cache-Control', 'no-store')
  async salud(): Promise<RespuestaSalud> {
    // Las tres comprobaciones van en paralelo para que la respuesta sea rápida.
    const [redis, postgres, detalle] = await Promise.all([
      // Redis: un PING.
      medir(() => this.redis.ping()),
      // PostgreSQL: cuenta las facturas (también demuestra que nw_lector puede leer).
      medir(async () => {
        const [fila] = await this.pg.consultar<{ facturas: number }>(
          'SELECT count(*)::int AS facturas FROM orders',
        );
        return fila?.facturas ?? null;
      }),
      // detalle-facturas-service: su /salud, por la misma vía que la llamada interna (sin pasar por Nginx).
      medir(() => this.detalleCliente.salud(LIMITE_MS)),
    ]);
    return {
      servicio: 'facturas-service',
      entorno: this.config.nombreEntorno,
      redis: { ok: redis.ok, ms: redis.ms, host: this.redis.host },
      postgres: { ok: postgres.ok, ms: postgres.ms, host: this.pg.host, facturas: postgres.valor },
      detalle: { ok: detalle.ok, ms: detalle.ms, host: this.detalleCliente.host },
    };
  }
}
