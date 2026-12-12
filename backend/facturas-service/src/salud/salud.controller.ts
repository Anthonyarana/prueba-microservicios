// GET /api/facturas/salud: estado de Redis y PostgreSQL. Siempre 200 mientras la API esté viva.
import { Controller, Get, Header, Inject } from '@nestjs/common';
import { CONFIGURACION, type Configuracion } from '../config/configuracion.js';
import { PostgresService } from '../postgres/postgres.service.js';
import { RedisService } from '../redis/redis.service.js';

const LIMITE_MS = 1500;

export interface RespuestaSalud {
  servicio: string;
  entorno: string;
  redis: { ok: boolean; ms: number | null; host: string };
  postgres: { ok: boolean; ms: number | null; host: string; facturas: number | null };
}

/** Ejecuta la comprobación con un límite de tiempo y mide cuánto tardó. */
async function medir<T>(comprobar: () => Promise<T>): Promise<{ ok: boolean; ms: number | null; valor: T | null }> {
  const inicio = performance.now();
  let temporizador: NodeJS.Timeout | undefined;
  try {
    const limite = new Promise<never>((_, rechazar) => {
      temporizador = setTimeout(() => rechazar(new Error('tiempo agotado')), LIMITE_MS);
    });
    const valor = await Promise.race([comprobar(), limite]);
    return { ok: true, ms: Math.round(performance.now() - inicio), valor };
  } catch {
    return { ok: false, ms: null, valor: null };
  } finally {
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
  @Header('Cache-Control', 'no-store')
  async salud(): Promise<RespuestaSalud> {
    const [redis, postgres] = await Promise.all([
      medir(() => this.redis.ping()),
      medir(async () => {
        const [fila] = await this.pg.consultar<{ facturas: number }>(
          'SELECT count(*)::int AS facturas FROM orders',
        );
        return fila?.facturas ?? null;
      }),
    ]);
    return {
      servicio: 'facturas-service',
      entorno: this.config.nombreEntorno,
      redis: { ok: redis.ok, ms: redis.ms, host: this.redis.host },
      postgres: { ok: postgres.ok, ms: postgres.ms, host: this.pg.host, facturas: postgres.valor },
    };
  }
}
