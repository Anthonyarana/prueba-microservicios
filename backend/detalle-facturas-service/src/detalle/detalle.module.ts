// Módulo del detalle de facturas: une el controlador (HTTP), el servicio (caché) y el repositorio (SQL).
import { Module } from '@nestjs/common';
import { DetalleController } from './detalle.controller.js';
import { DetalleRepository } from './detalle.repository.js';
import { DetalleService } from './detalle.service.js';

@Module({
  controllers: [DetalleController],
  providers: [DetalleRepository, DetalleService],
})
export class DetalleModule {}
