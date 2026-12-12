// Punto de entrada de facturas-service.
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { CONFIGURACION, cargarArchivoEnv, type Configuracion } from './config/configuracion.js';

async function arrancar(): Promise<void> {
  // En el host las variables vienen de .env; en Docker (fase VMs), del compose.
  cargarArchivoEnv();

  const app = await NestFactory.create(AppModule);
  const config = app.get<Configuracion>(CONFIGURACION);

  app.setGlobalPrefix('api/facturas');
  app.enableCors({
    origin: config.corsOrigin,
    exposedHeaders: ['X-Origen-Dato', 'X-Tiempo-Ms'],
  });
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.enableShutdownHooks();

  await app.listen(config.puerto);
}

await arrancar();
