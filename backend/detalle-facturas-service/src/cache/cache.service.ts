// Patrón cache-aside. Toda la lógica de caché del servicio vive aquí.
// 1. GET de la clave en Redis → si existe: origen 'redis'.
// 2. Si no existe → se ejecuta el cargador (PostgreSQL) y se guarda con TTL → origen 'postgres'.
// 3. Si Redis falla → advertencia (sin la clave ni datos de clientes) y respuesta desde PostgreSQL.
// No se guardan resultados vacíos ni facturas inexistentes.
import { Inject, Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';

/** De dónde salió el dato; se envía al frontend en la cabecera X-Origen-Dato. */
export type OrigenDato = 'redis' | 'postgres';

/** Los datos junto con su origen. */
export interface ConOrigen<T> {
  datos: T;
  origen: OrigenDato;
}

@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /**
   * Devuelve el dato de Redis si está; si no, lo carga de PostgreSQL y lo guarda en Redis.
   * @param clave clave de Redis (con prefijo fact:)
   * @param ttlSegundos segundos que durará en la caché
   * @param cargador función que consulta PostgreSQL cuando el dato no está en Redis
   * @param esVacio indica si el resultado está vacío (en ese caso no se guarda)
   */
  async obtenerOCargar<T>(
    clave: string,
    ttlSegundos: number,
    cargador: () => Promise<T>,
    esVacio: (datos: T) => boolean = (datos) => datos === null || datos === undefined,
  ): Promise<ConOrigen<T>> {
    // Paso 1: buscar en Redis. Redis guarda texto, así que se convierte de JSON a objeto.
    try {
      const guardado = await this.redis.get(clave);
      if (guardado !== null) return { datos: JSON.parse(guardado) as T, origen: 'redis' };
    } catch {
      // Redis caído o lento: no es un error para el usuario, se sigue con PostgreSQL.
      this.advertir('No se pudo leer de Redis; se consulta PostgreSQL');
    }

    // Paso 2: no estaba (o Redis falló) → se consulta PostgreSQL.
    const datos = await cargador();

    // Paso 3: se guarda en Redis con caducidad, salvo que el resultado esté vacío.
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
