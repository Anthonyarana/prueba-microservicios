import { Module } from '@nestjs/common';
import { CacheModule } from './cache/cache.module.js';
import { ConfigModule } from './config/config.module.js';
import { FacturasModule } from './facturas/facturas.module.js';
import { PostgresModule } from './postgres/postgres.module.js';
import { RedisModule } from './redis/redis.module.js';
import { SaludModule } from './salud/salud.module.js';

// SaludModule va ANTES que FacturasModule: así /salud no lo captura la ruta /:id.
@Module({
  imports: [ConfigModule, PostgresModule, RedisModule, CacheModule, SaludModule, FacturasModule],
})
export class AppModule {}
