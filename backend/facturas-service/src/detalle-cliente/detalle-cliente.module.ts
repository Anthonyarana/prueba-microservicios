// Módulo del cliente de detalle-facturas-service: la única puerta de facturas-service hacia el otro
// microservicio (principio X).
import { Global, Module } from '@nestjs/common';
import { DetalleClienteService } from './detalle-cliente.service.js';

// @Global: FacturasService (factura completa) y SaludController (estado del detalle) lo usan sin importarlo.
@Global()
@Module({
  providers: [DetalleClienteService],
  exports: [DetalleClienteService],
})
export class DetalleClienteModule {}
