// Controlador HTTP de facturas: recibe las peticiones, valida los parámetros,
// llama al servicio y añade las cabeceras de la demostración.
import { BadRequestException, Controller, Get, Inject, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { CabeceraFacturaDto } from './dto/factura-cabecera.dto.js';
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

  /** GET /api/facturas/:id → cabecera de una factura (404 si no existe). Las líneas: GET /api/detalle-facturas/:id. */
  @Get(':id')
  async obtener(
    // ParseIntPipe convierte el id a número; si no es un entero responde 400.
    @Param('id', new ParseIntPipe({ exceptionFactory: errorId })) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CabeceraFacturaDto> {
    // Cero, negativos o demasiado grandes también son 400.
    if (id <= 0 || id > MAX_ID) throw errorId();
    return ponerCabeceras(res, await this.servicio.obtener(id));
  }
}
