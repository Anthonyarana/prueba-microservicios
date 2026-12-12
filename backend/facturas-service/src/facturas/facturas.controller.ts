import { BadRequestException, Controller, Get, Inject, Param, ParseIntPipe, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { FacturaDetalleDto } from './dto/factura-detalle.dto.js';
import type { ListaFacturasDto } from './dto/factura-resumen.dto.js';
import { ListarFacturasQueryDto } from './dto/listar-facturas-query.dto.js';
import { FacturasService, type Respuesta } from './facturas.service.js';

const MAX_ID = 2_147_483_647;
const errorId = () => new BadRequestException('id debe ser un entero positivo');

/** Cabeceras de demostración: de dónde vino el dato y cuánto tardó. */
function ponerCabeceras<T>(res: Response, r: Respuesta<T>): T {
  res.setHeader('X-Origen-Dato', r.origen);
  res.setHeader('X-Tiempo-Ms', String(r.ms));
  res.setHeader('Cache-Control', 'no-store');
  return r.datos;
}

@Controller()
export class FacturasController {
  constructor(@Inject(FacturasService) private readonly servicio: FacturasService) {}

  @Get()
  async listar(
    @Query() query: ListarFacturasQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ListaFacturasDto> {
    return ponerCabeceras(res, await this.servicio.listar(query));
  }

  @Get(':id')
  async obtener(
    @Param('id', new ParseIntPipe({ exceptionFactory: errorId })) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<FacturaDetalleDto> {
    if (id <= 0 || id > MAX_ID) throw errorId();
    return ponerCabeceras(res, await this.servicio.obtener(id));
  }
}
