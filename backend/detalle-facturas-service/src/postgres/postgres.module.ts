// Módulo de PostgreSQL: crea una sola conexión (pool) a la base Northwind para todo el servicio.
import { Global, Module } from '@nestjs/common';
import { PostgresService } from './postgres.service.js';

// @Global: el repositorio del detalle y /salud pueden usar PostgresService sin importar este módulo.
@Global()
@Module({
  providers: [PostgresService],
  exports: [PostgresService],
})
export class PostgresModule {}
