// Módulo de Redis: crea una sola conexión a Redis (la caché) para todo el servicio.
import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service.js';

// @Global: CacheService y /salud pueden usar RedisService sin importar este módulo.
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
