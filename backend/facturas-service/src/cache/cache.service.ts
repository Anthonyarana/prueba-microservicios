// Patrón cache-aside. Toda la lógica de caché del servicio vive aquí.
// 1. GET de la clave en Redis → si existe: origen 'redis'.
// 2. Si no existe → se ejecuta el cargador (PostgreSQL) y se guarda con TTL → origen 'postgres'.
// 3. Si Redis falla → advertencia (sin la clave ni datos de clientes) y respuesta desde PostgreSQL.
// No se guardan resultados vacíos ni facturas inexistentes.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

export type OrigenDato = 'redis' | 'postgres';

export interface ConOrigen<T> {
  datos: T;
  origen: OrigenDato;
}

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async obtenerOCargar<T>(
    clave: string,
    ttlSegundos: number,
    cargador: () => Promise<T>,
    esVacio: (datos: T) => boolean = (datos) => datos === null || datos === undefined,
  ): Promise<ConOrigen<T>> {
    try {
      const guardado = await this.redis.get(clave);
      if (guardado !== null) return { datos: JSON.parse(guardado) as T, origen: 'redis' };
    } catch {
      this.advertir('No se pudo leer de Redis; se consulta PostgreSQL');
    }

    const datos = await cargador();

    if (!esVacio(datos)) {
      try {
        await this.redis.set(clave, JSON.stringify(datos), ttlSegundos);
      } catch {
        this.advertir('No se pudo guardar en Redis; la respuesta sigue desde PostgreSQL');
      }
    }
    return { datos, origen: 'postgres' };
  }

  /** Si RedisService ya avisó de la caída, no se repite la advertencia en cada petición. */
  private advertir(mensaje: string): void {
    if (!this.redis.caido) this.logger.warn(mensaje);
  }
}
