// Módulo de configuración: lee y valida las variables de entorno UNA vez al arrancar
// y comparte el resultado con todo el servicio.
import { Global, Module } from '@nestjs/common';
import { CONFIGURACION, cargarConfiguracion } from './configuracion.js';

// @Global: cualquier clase puede pedir la configuración sin importar este módulo.
@Global()
@Module({
  // Registra la configuración con el token CONFIGURACION; la crea la función cargarConfiguracion().
  providers: [{ provide: CONFIGURACION, useFactory: () => cargarConfiguracion() }],
  exports: [CONFIGURACION],
})
export class ConfigModule {}
