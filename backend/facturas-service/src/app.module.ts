// Módulo raíz: reúne todos los módulos del servicio para que NestJS los cree y los conecte.
import { Module } from '@nestjs/common';
import { CacheModule } from './cache/cache.module.js';
import { ConfigModule } from './config/config.module.js';
import { DetalleClienteModule } from './detalle-cliente/detalle-cliente.module.js';
import { FacturasModule } from './facturas/facturas.module.js';
import { PostgresModule } from './postgres/postgres.module.js';
import { RedisModule } from './redis/redis.module.js';
import { SaludModule } from './salud/salud.module.js';

// Orden de los módulos:
// - Config, Postgres, Redis y Cache son la base que usan los demás.
// - DetalleCliente es el cliente HTTP de detalle-facturas-service (el otro microservicio).
// - SaludModule va ANTES que FacturasModule: así /salud no lo captura la ruta /:id.
@Module({
  imports: [
    ConfigModule,
    PostgresModule,
    RedisModule,
    CacheModule,
    DetalleClienteModule,
    SaludModule,
    FacturasModule,
  ],
})
export class AppModule {}
