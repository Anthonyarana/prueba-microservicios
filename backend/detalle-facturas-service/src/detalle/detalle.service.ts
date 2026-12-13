// Lógica del detalle de facturas: arma la clave de caché, mide el tiempo y pide las líneas al repositorio.
// La caché (Redis/PostgreSQL) la resuelve CacheService.
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CacheService, type OrigenDato } from '../cache/cache.service.js';
import { CONFIGURACION, type Configuracion } from '../config/configuracion.js';
import type { DetalleFacturaDto } from './dto/detalle-factura.dto.js';
import { DetalleRepository, aDosDecimales } from './detalle.repository.js';

/** Datos + de dónde salieron + cuánto tardó (el controlador lo pasa a cabeceras). */
export interface Respuesta<T> {
  datos: T;
  origen: OrigenDato;
  ms: number;
}

@Injectable()
export class DetalleService {
  /** Segundos que dura cada respuesta en Redis (CACHE_TTL_SEGUNDOS). */
  private readonly ttl: number;

  constructor(
    @Inject(DetalleRepository) private readonly repositorio: DetalleRepository,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(CONFIGURACION) config: Configuracion,
  ) {
    this.ttl = config.cacheTtlSegundos;
  }

  /** Líneas de una factura con su total; 404 si no tiene líneas (la factura no existe). */
  async obtener(id: number): Promise<Respuesta<DetalleFacturaDto>> {
    // Se mide el tiempo total (Redis o PostgreSQL) para la cabecera X-Tiempo-Ms.
    const inicio = performance.now();
    const { datos, origen } = await this.cache.obtenerOCargar<DetalleFacturaDto | null>(
      // Prefijo propio de este microservicio: detfact: (el de facturas-service es fact:).
      `detfact:item:${id}`,
      this.ttl,
      // Cargador: solo se ejecuta si el dato no está en Redis.
      async () => {
        const lineas = await this.repositorio.obtenerLineas(id);
        // Sin líneas = esa factura no existe (y por ser null no se guarda en caché).
        if (lineas.length === 0) return null;
        // Total de la factura = suma de los subtotales de sus líneas.
        const totalLineas = aDosDecimales(lineas.reduce((suma, l) => suma + l.subtotal, 0));
        return { orderId: id, lineas, totalLineas };
      },
    );
    if (datos === null) throw new NotFoundException('Detalle de factura no encontrado');
    return { datos, origen, ms: Math.round(performance.now() - inicio) };
  }
}
