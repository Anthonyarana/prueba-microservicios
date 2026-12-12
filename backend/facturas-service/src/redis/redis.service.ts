// Cliente de Redis (caché). Si Redis cae, las llamadas fallan rápido y el servicio sigue con PostgreSQL.
// Prohibido en este servicio: FLUSHALL, FLUSHDB, KEYS y CONFIG.
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CONFIGURACION, hostDeUrl, type Configuracion } from '../config/configuracion.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly cliente: Redis;
  /** host:puerto, sin credenciales (para /salud). */
  readonly host: string;
  /** true mientras Redis está caído: evita repetir la misma advertencia en cada petición. */
  caido = false;

  constructor(@Inject(CONFIGURACION) config: Configuracion) {
    this.host = hostDeUrl(config.redisUrl, 6379);
    this.cliente = new Redis(config.redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 1000,
    });
    this.cliente.on('error', () => {
      if (!this.caido) {
        this.caido = true;
        this.logger.warn(`Redis no disponible (${this.host}); se responde desde PostgreSQL`);
      }
    });
    this.cliente.on('ready', () => {
      if (this.caido) this.logger.log(`Redis disponible de nuevo (${this.host})`);
      this.caido = false;
    });
  }

  get(clave: string): Promise<string | null> {
    return this.cliente.get(clave);
  }

  /** Guarda siempre con TTL (EX en segundos). */
  async set(clave: string, valor: string, ttlSegundos: number): Promise<void> {
    await this.cliente.set(clave, valor, 'EX', ttlSegundos);
  }

  ping(): Promise<string> {
    return this.cliente.ping();
  }

  onModuleDestroy(): void {
    this.cliente.disconnect();
  }
}
