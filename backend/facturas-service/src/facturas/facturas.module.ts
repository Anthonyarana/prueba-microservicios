// Módulo de facturas: une el controlador (HTTP), el servicio (caché) y el repositorio (SQL).
import { Module } from '@nestjs/common';
import { FacturasController } from './facturas.controller.js';
import { FacturasRepository } from './facturas.repository.js';
import { FacturasService } from './facturas.service.js';

@Module({
  controllers: [FacturasController],
  providers: [FacturasRepository, FacturasService],
})
export class FacturasModule {}
