// Módulo de caché: ofrece el patrón cache-aside (Redis primero, PostgreSQL si no está el dato).
import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service.js';

// @Global: FacturasService puede usar CacheService sin importar este módulo.
@Global()
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
