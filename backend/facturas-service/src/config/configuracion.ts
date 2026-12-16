// Lectura y validación de variables de entorno. Nunca se escriben IPs, puertos ni contraseñas en el código:
// el mismo código funciona en el host y en las VMs cambiando solo estas variables.
import { existsSync } from 'node:fs';

/** Configuración del servicio ya validada y con los tipos correctos. */
export interface Configuracion {
  /** Puerto HTTP donde escucha el servicio (PORT). */
  puerto: number;
  /** Conexión a PostgreSQL con el usuario de solo lectura (DATABASE_URL). */
  databaseUrl: string;
  /** Conexión a Redis (REDIS_URL). */
  redisUrl: string;
  /** Origen del frontend permitido por CORS (CORS_ORIGIN). */
  corsOrigin: string;
  /** Segundos que dura cada dato en la caché (CACHE_TTL_SEGUNDOS). */
  cacheTtlSegundos: number;
  /** Nombre del entorno que se muestra en /salud: "host" o "VM1" (NOMBRE_ENTORNO). */
  nombreEntorno: string;
  /** URL base de detalle-facturas-service, sin /api ni barra final (DETALLE_FACTURAS_URL). */
  detalleUrl: string;
  /** Tiempo límite de la llamada a detalle-facturas-service, en ms (DETALLE_TIMEOUT_MS, 2000 por defecto). */
  detalleTimeoutMs: number;
}

/** Token de inyección de la configuración validada. */
export const CONFIGURACION = Symbol('CONFIGURACION');

// Variables sin las cuales el servicio no puede funcionar.
const REQUERIDAS = [
  'PORT',
  'DATABASE_URL',
  'REDIS_URL',
  'CORS_ORIGIN',
  'CACHE_TTL_SEGUNDOS',
  'NOMBRE_ENTORNO',
  'DETALLE_FACTURAS_URL',
] as const;

/** Tiempo límite de la llamada al detalle si no se indica DETALLE_TIMEOUT_MS (principio X: 2 s). */
const DETALLE_TIMEOUT_POR_DEFECTO = 2000;

/** En el host se usa un archivo .env; en Docker (fase VMs) las variables llegan desde el compose. */
export function cargarArchivoEnv(ruta = '.env'): void {
  // Si el archivo no existe (en Docker) no se hace nada: las variables ya están en el entorno.
  if (existsSync(ruta)) process.loadEnvFile(ruta);
}

/** Convierte el texto en número y comprueba que sea un entero mayor que cero. */
function enteroPositivo(nombre: string, valor: string): number {
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero <= 0) {
    throw new Error(`La variable de entorno ${nombre} debe ser un entero positivo`);
  }
  return numero;
}

/** Comprueba que sea una URL http:// o https:// y le quita la barra final ("http://x:3002/" → "http://x:3002"). */
function urlHttp(nombre: string, valor: string): string {
  const texto = valor.trim();
  let protocolo = '';
  try {
    protocolo = new URL(texto).protocol;
  } catch {
    // Texto que no es una URL: cae en el error de abajo.
  }
  if (protocolo !== 'http:' && protocolo !== 'https:') {
    throw new Error(`La variable de entorno ${nombre} debe ser una URL http:// o https://`);
  }
  return texto.replace(/\/+$/, '');
}

/** Valida las variables. Si falta una, el servicio no arranca y dice cuál falta. */
export function cargarConfiguracion(entorno: NodeJS.ProcessEnv = process.env): Configuracion {
  // 1) Todas las requeridas deben existir y no estar vacías.
  for (const nombre of REQUERIDAS) {
    if (!entorno[nombre]?.trim()) throw new Error(`Falta la variable de entorno ${nombre}`);
  }
  // 2) Se arma el objeto de configuración, quitando espacios y convirtiendo los números.
  return {
    puerto: enteroPositivo('PORT', entorno.PORT!),
    databaseUrl: entorno.DATABASE_URL!.trim(),
    redisUrl: entorno.REDIS_URL!.trim(),
    corsOrigin: entorno.CORS_ORIGIN!.trim(),
    cacheTtlSegundos: enteroPositivo('CACHE_TTL_SEGUNDOS', entorno.CACHE_TTL_SEGUNDOS!),
    nombreEntorno: entorno.NOMBRE_ENTORNO!.trim(),
    // Dirección del otro microservicio: nunca escrita en el código (principio X).
    detalleUrl: urlHttp('DETALLE_FACTURAS_URL', entorno.DETALLE_FACTURAS_URL!),
    // Opcional: si no viene (o viene vacía) se usan 2000 ms.
    detalleTimeoutMs: entorno.DETALLE_TIMEOUT_MS?.trim()
      ? enteroPositivo('DETALLE_TIMEOUT_MS', entorno.DETALLE_TIMEOUT_MS)
      : DETALLE_TIMEOUT_POR_DEFECTO,
  };
}

/** "postgresql://usuario:clave@host:5433/db" → "host:5433" (sin usuario ni contraseña). */
export function hostDeUrl(url: string, puertoPorDefecto: number): string {
  try {
    const u = new URL(url);
    // Si la URL no trae puerto se usa el de por defecto (5432 para PostgreSQL, 6379 para Redis).
    return `${u.hostname}:${u.port || puertoPorDefecto}`;
  } catch {
    // URL mal escrita: no se muestra nada de ella para no filtrar la contraseña.
    return 'desconocido';
  }
}
