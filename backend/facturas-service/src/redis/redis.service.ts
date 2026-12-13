// Cliente de Redis (caché). Si Redis cae, las llamadas fallan rápido y el servicio sigue con PostgreSQL.
// Prohibido en este servicio: FLUSHALL, FLUSHDB, KEYS y CONFIG.
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { CONFIGURACION, hostDeUrl, type Configuracion } from '../config/configuracion.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  /** Conexión de ioredis; se reconecta sola cuando Redis vuelve. */
  private readonly cliente: Redis;
  /** host:puerto, sin credenciales (para /salud). */
  readonly host: string;
  /** true mientras Redis está caído: evita repetir la misma advertencia en cada petición. */
  caido = false;

  constructor(@Inject(CONFIGURACION) config: Configuracion) {
    this.host = hostDeUrl(config.redisUrl, 6379);
    this.cliente = new Redis(config.redisUrl, {
      // Solo 1 reintento por comando: si Redis no está, se pasa a PostgreSQL enseguida.
      maxRetriesPerRequest: 1,
      // Sin conexión, los comandos fallan al momento en vez de quedarse en cola esperando.
      enableOfflineQueue: false,
      // Máximo 1 s para conectar.
      connectTimeout: 1000,
    });
    // Se dispara en cada error de conexión: solo se avisa la primera vez de cada caída.
    this.cliente.on('error', () => {
      if (!this.caido) {
        this.caido = true;
        this.logger.warn(`Redis no disponible (${this.host}); se responde desde PostgreSQL`);
      }
    });
    // Se dispara cuando la conexión queda lista (al arrancar o al recuperarse de una caída).
    this.cliente.on('ready', () => {
      if (this.caido) this.logger.log(`Redis disponible de nuevo (${this.host})`);
      this.caido = false;
    });
  }

  /** Lee una clave; devuelve null si no existe (o ya caducó). */
  get(clave: string): Promise<string | null> {
    return this.cliente.get(clave);
  }

  /** Guarda siempre con TTL (EX en segundos). */
  async set(clave: string, valor: string, ttlSegundos: number): Promise<void> {
    await this.cliente.set(clave, valor, 'EX', ttlSegundos);
  }

  /** Comprueba que Redis responde (devuelve "PONG"). Lo usa /salud. */
  ping(): Promise<string> {
    return this.cliente.ping();
  }

  /** Al apagar el servicio se cierra la conexión. */
  onModuleDestroy(): void {
    this.cliente.disconnect();
  }
}
