// Lógica de negocio de facturas: arma la clave de caché, mide el tiempo y decide
// qué pedir al repositorio. La caché (Redis/PostgreSQL) la resuelve CacheService.
// Para una factura, además, pide las líneas a detalle-facturas-service (DetalleClienteService).
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CacheService, type OrigenDato } from '../cache/cache.service.js';
import { CONFIGURACION, type Configuracion } from '../config/configuracion.js';
import { DetalleClienteService } from '../detalle-cliente/detalle-cliente.service.js';
import type { CabeceraFacturaDto } from './dto/factura-cabecera.dto.js';
import type { BloqueLineas, FacturaCompletaDto } from './dto/factura-completa.dto.js';
import type { ListaFacturasDto } from './dto/factura-resumen.dto.js';
import type { ListarFacturasQueryDto } from './dto/listar-facturas-query.dto.js';
import { FacturasRepository } from './facturas.repository.js';

/** Datos + de dónde salieron + cuánto tardó (el controlador lo pasa a cabeceras). */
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
  /** Segundos que dura cada respuesta en Redis (CACHE_TTL_SEGUNDOS). */
  private readonly ttl: number;

  constructor(
    @Inject(FacturasRepository) private readonly repositorio: FacturasRepository,
    @Inject(CacheService) private readonly cache: CacheService,
    @Inject(DetalleClienteService) private readonly detalle: DetalleClienteService,
    @Inject(CONFIGURACION) config: Configuracion,
  ) {
    this.ttl = config.cacheTtlSegundos;
  }

  /** Listado paginado (con búsqueda opcional). */
  async listar(query: ListarFacturasQueryDto): Promise<Respuesta<ListaFacturasDto>> {
    const { pagina, tamano } = query;
    const buscar = normalizarBuscar(query.buscar);
    // Una clave distinta por cada combinación de página, tamaño y búsqueda.
    // La clave contiene el texto buscado: nunca se escribe en logs.
    const clave = `fact:lista:p${pagina}:t${tamano}:q${buscar ?? ''}`;

    // Se mide el tiempo total (Redis o PostgreSQL) para la cabecera X-Tiempo-Ms.
    const inicio = performance.now();
    const { datos, origen } = await this.cache.obtenerOCargar<ListaFacturasDto>(
      clave,
      this.ttl,
      // Cargador: solo se ejecuta si el dato no está en Redis.
      async () => {
        // Las filas de la página y el total se piden a PostgreSQL a la vez.
        const [filas, total] = await Promise.all([
          // OFFSET: página 1 → salta 0, página 2 → salta 20, etc.
          this.repositorio.listarFacturas(buscar, tamano, (pagina - 1) * tamano),
          this.repositorio.contarFacturas(buscar),
        ]);
        return { datos: filas, total, pagina, tamano };
      },
      // Una página sin filas no se guarda en caché.
      (lista) => lista.datos.length === 0,
    );
    return { datos, origen, ms: Math.round(performance.now() - inicio) };
  }

  /**
   * Factura completa: cabecera (de aquí) + líneas (de detalle-facturas-service); 404 si no existe.
   * En cadena: primero la cabecera y, solo si existe, la llamada al detalle (con un id inválido o una
   * factura inexistente no se llama a nadie). Si el detalle falla, la factura sale igual con la cabecera
   * y las líneas marcadas como no disponibles. La respuesta completa NO se guarda en caché: cada servicio
   * guarda solo lo suyo (fact:cab aquí, detfact:item en el detalle).
   * `origen` es el de la cabecera y `ms` el tiempo total (cabecera + llamada).
   */
  async obtener(id: number): Promise<Respuesta<FacturaCompletaDto>> {
    const inicio = performance.now();

    // 1) Cabecera con cache-aside, igual que antes.
    const { datos: cabecera, origen } = await this.cache.obtenerOCargar<CabeceraFacturaDto | null>(
      // "cab" = cabecera. Las líneas se guardan aparte con el prefijo detfact: del otro microservicio.
      `fact:cab:${id}`,
      this.ttl,
      // Cargador: null si la factura no existe (y por ser null no se guarda en caché).
      () => this.repositorio.obtenerCabecera(id),
    );
    if (cabecera === null) throw new NotFoundException('Factura no encontrada');
    const msCabecera = Math.round(performance.now() - inicio);

    // 2) Líneas: llamada HTTP al otro microservicio. Nunca lanza: si falla trae el motivo.
    const r = await this.detalle.obtenerLineas(id);
    const lineas: BloqueLineas = r.disponible
      ? { disponible: true, lineas: r.lineas, totalLineas: r.totalLineas, origen: r.origen, ms: r.ms }
      : { disponible: false, motivo: r.motivo, mensaje: r.mensaje };

    // 3) Se junta todo en una respuesta.
    const datos: FacturaCompletaDto = {
      cabecera,
      origenCabecera: origen,
      msCabecera,
      lineas,
      llamada: { servicio: 'detalle-facturas-service', ruta: r.ruta, estado: r.estado, ms: r.msLlamada },
    };
    return { datos, origen, ms: Math.round(performance.now() - inicio) };
  }
}
