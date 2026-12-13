// GET /api/detalle-facturas/salud: estado de Redis y PostgreSQL. Siempre 200 mientras la API esté viva.
import { Controller, Get, Header, Inject } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../config/configuracion.js';
import { PostgresService } from '../postgres/postgres.service.js';
import { RedisService } from '../redis/redis.service.js';

// Tiempo máximo que se espera a cada componente antes de darlo por caído.
const LIMITE_MS = 1500;

/** Forma de la respuesta de /salud (el frontend la usa para pintar la franja de estado). */
export interface RespuestaSalud {
  servicio: string;
  entorno: string;
  redis: { ok: boolean; ms: number | null; host: string };
  postgres: { ok: boolean; ms: number | null; host: string; lineas: number | null };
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
  ) {}

  @Get('salud')
  // no-store: el navegador nunca debe guardar esta respuesta; el estado se consulta en vivo.
  @Header('Cache-Control', 'no-store')
  async salud(): Promise<RespuestaSalud> {
    // Las dos comprobaciones van en paralelo para que la respuesta sea rápida.
    const [redis, postgres] = await Promise.all([
      // Redis: un PING.
      medir(() => this.redis.ping()),
      // PostgreSQL: cuenta las líneas de detalle (también demuestra que nw_lector puede leer order_details).
      medir(async () => {
        const [fila] = await this.pg.consultar<{ lineas: number }>(
          'SELECT count(*)::int AS lineas FROM order_details',
        );
        return fila?.lineas ?? null;
      }),
    ]);
    return {
      servicio: 'detalle-facturas-service',
      entorno: this.config.nombreEntorno,
      redis: { ok: redis.ok, ms: redis.ms, host: this.redis.host },
      postgres: { ok: postgres.ok, ms: postgres.ms, host: this.pg.host, lineas: postgres.valor },
    };
  }
}
