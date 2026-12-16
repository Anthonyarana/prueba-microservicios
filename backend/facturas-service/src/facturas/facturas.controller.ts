// Controlador HTTP de facturas: recibe las peticiones, valida los parámetros,
// llama al servicio y añade las cabeceras de la demostración.
import { BadRequestException, Controller, Get, Inject, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { FacturaCompletaDto } from './dto/factura-completa.dto.js';
import type { ListaFacturasDto } from './dto/factura-resumen.dto.js';
import { ListarFacturasQueryDto } from './dto/listar-facturas-query.dto.js';
import { FacturasService, type Respuesta } from './facturas.service.js';

// Mayor número que cabe en un int de PostgreSQL: un id más grande haría fallar la consulta.
const MAX_ID = 2_147_483_647;
// Error 400 que se devuelve cuando el id no es válido.
const errorId = () => new BadRequestException('id debe ser un entero positivo');

/** Cabeceras de demostración: de dónde vino el dato y cuánto tardó. */
function ponerCabeceras<T>(res: Response, r: Respuesta<T>): T {
  res.setHeader('X-Origen-Dato', r.origen);
  res.setHeader('X-Tiempo-Ms', String(r.ms));
  // El navegador no debe guardar la respuesta: cada consulta tiene que llegar al servicio.
  res.setHeader('Cache-Control', 'no-store');
  return r.datos;
}

// Sin ruta propia: hereda el prefijo global /api/facturas (definido en main.ts).
@Controller()
export class FacturasController {
  constructor(@Inject(FacturasService) private readonly servicio: FacturasService) {}

  /** GET /api/facturas?pagina=1&tamano=20&buscar=texto → una página del listado. */
  @Get()
  async listar(
    // Los parámetros de la URL se validan con ListarFacturasQueryDto (400 si no son válidos).
    @Query() query: ListarFacturasQueryDto,
    // passthrough: se usa la respuesta solo para poner cabeceras; Nest sigue enviando el JSON.
    @Res({ passthrough: true }) res: Response,
  ): Promise<ListaFacturasDto> {
    return ponerCabeceras(res, await this.servicio.listar(query));
  }

  /**
   * GET /api/facturas/:id → factura completa: cabecera + líneas pedidas a detalle-facturas-service (404 si no
   * existe). X-Origen-Dato es el origen de la cabecera y X-Tiempo-Ms el tiempo total (cabecera + llamada).
   */
  @Get(':id')
  async obtener(
    // ParseIntPipe convierte el id a número; si no es un entero responde 400.
    @Param('id', new ParseIntPipe({ exceptionFactory: errorId })) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<FacturaCompletaDto> {
    // Cero, negativos o demasiado grandes también son 400 (antes de consultar nada ni llamar al detalle).
    if (id <= 0 || id > MAX_ID) throw errorId();
    const r = await this.servicio.obtener(id);
    // Cabeceras de la llamada interna, para verla con curl -i sin leer el cuerpo:
    // de dónde vinieron las líneas (o "no-disponible") y cuánto duró la llamada a detalle-facturas-service.
    const { lineas, llamada } = r.datos;
    res.setHeader('X-Origen-Lineas', lineas.disponible ? lineas.origen : 'no-disponible');
    res.setHeader('X-Tiempo-Llamada-Ms', String(llamada.ms));
    return ponerCabeceras(res, r);
  }
}
