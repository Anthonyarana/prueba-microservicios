// Controlador HTTP del detalle de facturas: valida el id, llama al servicio y añade las cabeceras de la demostración.
// GET /api/detalle-facturas/:id lo usa facturas-service para la factura completa: copia X-Origen-Dato y X-Tiempo-Ms
// en su respuesta. Por eso este contrato no puede cambiar sin cambiar también el de facturas-service.
import { BadRequestException, Controller, Get, Inject, Param, ParseIntPipe, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { DetalleFacturaDto } from './dto/detalle-factura.dto.js';
import { DetalleService, type Respuesta } from './detalle.service.js';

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

// Sin ruta propia: hereda el prefijo global /api/detalle-facturas (definido en main.ts).
@Controller()
export class DetalleController {
  constructor(@Inject(DetalleService) private readonly servicio: DetalleService) {}

  /** GET /api/detalle-facturas/:id → líneas de la factura y su total (404 si no existe). */
  @Get(':id')
  async obtener(
    // ParseIntPipe convierte el id a número; si no es un entero responde 400.
    @Param('id', new ParseIntPipe({ exceptionFactory: errorId })) id: number,
    // passthrough: se usa la respuesta solo para poner cabeceras; Nest sigue enviando el JSON.
    @Res({ passthrough: true }) res: Response,
  ): Promise<DetalleFacturaDto> {
    // Cero, negativos o demasiado grandes también son 400.
    if (id <= 0 || id > MAX_ID) throw errorId();
    return ponerCabeceras(res, await this.servicio.obtener(id));
  }
}
