// Punto de entrada de facturas-service: crea la aplicación NestJS, la configura y la pone a escuchar.
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { CONFIGURACION, cargarArchivoEnv, type Configuracion } from './config/configuracion.js';

async function arrancar(): Promise<void> {
  // En el host las variables vienen de .env; en Docker (fase VMs), del compose.
  cargarArchivoEnv();

  // Crea la aplicación a partir del módulo raíz (que reúne todos los demás módulos).
  const app = await NestFactory.create(AppModule);
  // Obtiene la configuración ya validada (puerto, URLs, CORS…) desde el contenedor de dependencias.
  const config = app.get<Configuracion>(CONFIGURACION);

  // Todas las rutas empiezan por /api/facturas (así las reconoce el gateway Nginx de la VM 1).
  app.setGlobalPrefix('api/facturas');
  // CORS: solo el frontend indicado en CORS_ORIGIN puede llamar a la API desde el navegador.
  // exposedHeaders permite que el navegador lea las cabeceras de la demostración
  // (las 2 últimas solo las lleva la factura completa: origen de las líneas y duración de la llamada interna).
  app.enableCors({
    origin: config.corsOrigin,
    exposedHeaders: ['X-Origen-Dato', 'X-Tiempo-Ms', 'X-Origen-Lineas', 'X-Tiempo-Llamada-Ms'],
  });
  // Validación automática de los parámetros de entrada con los DTO:
  // transform convierte "2" en 2, whitelist quita campos desconocidos y
  // forbidNonWhitelisted responde 400 si llega un parámetro que no existe.
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  // Al detener el contenedor se cierran bien las conexiones a PostgreSQL y Redis.
  app.enableShutdownHooks();

  // Empieza a atender peticiones HTTP en el puerto configurado (3001).
  await app.listen(config.puerto);
}

await arrancar();
