// Lectura y validación de variables de entorno. Nunca se escriben IPs, puertos ni contraseñas en el código.
import { existsSync } from 'node:fs';

export interface Configuracion {
  puerto: number;
  databaseUrl: string;
  redisUrl: string;
  corsOrigin: string;
  cacheTtlSegundos: number;
  nombreEntorno: string;
}

/** Token de inyección de la configuración validada. */
export const CONFIGURACION = Symbol('CONFIGURACION');

const REQUERIDAS = [
  'PORT',
  'DATABASE_URL',
  'REDIS_URL',
  'CORS_ORIGIN',
  'CACHE_TTL_SEGUNDOS',
  'NOMBRE_ENTORNO',
] as const;

/** En el host se usa un archivo .env; en Docker (fase VMs) las variables llegan desde el compose. */
export function cargarArchivoEnv(ruta = '.env'): void {
  if (existsSync(ruta)) process.loadEnvFile(ruta);
}

function enteroPositivo(nombre: string, valor: string): number {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero <= 0) {
    throw new Error(`La variable de entorno ${nombre} debe ser un entero positivo`);
  }
  return numero;
}

/** Valida las variables. Si falta una, el servicio no arranca y dice cuál falta. */
export function cargarConfiguracion(entorno: NodeJS.ProcessEnv = process.env): Configuracion {
  for (const nombre of REQUERIDAS) {
    if (!entorno[nombre]?.trim()) throw new Error(`Falta la variable de entorno ${nombre}`);
  }
  return {
    puerto: enteroPositivo('PORT', entorno.PORT!),
    databaseUrl: entorno.DATABASE_URL!.trim(),
    redisUrl: entorno.REDIS_URL!.trim(),
    corsOrigin: entorno.CORS_ORIGIN!.trim(),
    cacheTtlSegundos: enteroPositivo('CACHE_TTL_SEGUNDOS', entorno.CACHE_TTL_SEGUNDOS!),
    nombreEntorno: entorno.NOMBRE_ENTORNO!.trim(),
  };
}

/** "postgresql://usuario:clave@host:5433/db" → "host:5433" (sin usuario ni contraseña). */
export function hostDeUrl(url: string, puertoPorDefecto: number): string {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || puertoPorDefecto}`;
  } catch {
    return 'desconocido';
  }
}
