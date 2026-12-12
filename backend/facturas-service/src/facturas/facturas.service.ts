import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CacheService, type OrigenDato } from '../cache/cache.service.js';
import { CONFIGURACION, type Configuracion } from '../config/configuracion.js';
import type { FacturaDetalleDto } from './dto/factura-detalle.dto.js';
import type { ListaFacturasDto } from './dto/factura-resumen.dto.js';
import type { ListarFacturasQueryDto } from './dto/listar-facturas-query.dto.js';
import { FacturasRepository, aDosDecimales } from './facturas.repository.js';

export interface Respuesta<T> {
  datos: T;
  origen: OrigenDato;
  ms: number;
}

/** Recorta y pasa a minúsculas (ILIKE no distingue mayúsculas); null si queda vacío. */
export function normalizarBuscar(buscar: string | undefined): string | null {
  const texto = buscar?.trim().toLowerCase() ?? '';
  return texto === '' ? null : texto;
}

@Injectable()
export class FacturasService {
  private readonly ttl: number;

  constructor(
    @Inject(FacturasRepository) private readonly repositorio: FacturasRepository,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(CONFIGURACION) config: Configuracion,
  ) {
    this.ttl = config.cacheTtlSegundos;
  }

  async listar(query: ListarFacturasQueryDto): Promise<Respuesta<ListaFacturasDto>> {
    const { pagina, tamano } = query;
    const buscar = normalizarBuscar(query.buscar);
    // La clave contiene el texto buscado: nunca se escribe en logs.
    const clave = `fact:lista:p${pagina}:t${tamano}:q${buscar ?? ''}`;

    const inicio = performance.now();
    const { datos, origen } = await this.cache.obtenerOCargar<ListaFacturasDto>(
      clave,
      this.ttl,
      async () => {
        const [filas, total] = await Promise.all([
          this.repositorio.listarFacturas(buscar, tamano, (pagina - 1) * tamano),
          this.repositorio.contarFacturas(buscar),
        ]);
        return { datos: filas, total, pagina, tamano };
      },
      (lista) => lista.datos.length === 0,
    );
    return { datos, origen, ms: Math.round(performance.now() - inicio) };
  }

  async obtener(id: number): Promise<Respuesta<FacturaDetalleDto>> {
    const inicio = performance.now();
    const { datos, origen } = await this.cache.obtenerOCargar<FacturaDetalleDto | null>(
      `fact:item:${id}`,
      this.ttl,
      async () => {
        const [factura, lineas] = await Promise.all([
          this.repositorio.obtenerCabecera(id),
          this.repositorio.obtenerLineas(id),
        ]);
        if (!factura) return null;
        const totalLineas = aDosDecimales(lineas.reduce((suma, l) => suma + l.subtotal, 0));
        return { factura, lineas, totalLineas };
      },
    );
    if (datos === null) throw new NotFoundException('Factura no encontrada');
    return { datos, origen, ms: Math.round(performance.now() - inicio) };
  }
}
