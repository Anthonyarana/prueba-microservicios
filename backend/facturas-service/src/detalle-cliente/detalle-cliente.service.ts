// Cliente HTTP de detalle-facturas-service: es el ÚNICO lugar donde facturas-service habla con el otro
// microservicio (principio X de la constitución).
// - La dirección llega por DETALLE_FACTURAS_URL (nunca escrita en el código) y la llamada no pasa por Nginx.
// - Tiene tiempo límite (DETALLE_TIMEOUT_MS, 2 s por defecto): al pasarlo se cancela la petición.
// - Nunca lanza una excepción: si el detalle falla devuelve "no disponible" con el motivo, y facturas-service
//   responde igual con la cabecera (degradación, no fallo en cascada).
// - Cada llamada deja una línea en el log (ruta, código o motivo y ms), sin datos de clientes.
// Se usa fetch y AbortSignal.timeout, que vienen con Node.js: sin librerías nuevas.
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { OrigenDato } from '../cache/cache.service.js';
import { CONFIGURACION, hostDeUrl, type Configuracion } from '../config/configuracion.js';
import type { MotivoNoDisponible } from '../facturas/dto/factura-completa.dto.js';
import type { DetalleFacturaDto, LineaFacturaDto } from './dto/linea-factura.dto.js';

/** Resultado de pedir las líneas de una factura al detalle (data-model §3). */
export type ResultadoDetalle =
  | {
      disponible: true;
      lineas: LineaFacturaDto[];
      totalLineas: number;
      /** Origen que informó el detalle (cabecera X-Origen-Dato). */
      origen: OrigenDato;
      /** Tiempo que informó el detalle (cabecera X-Tiempo-Ms). */
      ms: number;
      /** Ruta llamada, sin host: /api/detalle-facturas/{id}. */
      ruta: string;
      estado: 200;
      /** Duración de toda la llamada, medida aquí. */
      msLlamada: number;
    }
  | {
      disponible: false;
      motivo: MotivoNoDisponible;
      /** Mensaje en español para el usuario. */
      mensaje: string;
      ruta: string;
      /** Código HTTP recibido; null si no hubo respuesta. */
      estado: number | null;
      msLlamada: number;
    };

@Injectable()
export class DetalleClienteService {
  // Las líneas del log salen con la etiqueta [DetalleCliente].
  private readonly logger = new Logger('DetalleCliente');

  /** host:puerto de detalle-facturas-service (de DETALLE_FACTURAS_URL), para mostrarlo en /salud. */
  readonly host: string;

  constructor(@Inject(CONFIGURACION) private readonly config: Configuracion) {
    this.host = hostDeUrl(config.detalleUrl, new URL(config.detalleUrl).protocol === 'https:' ? 443 : 80);
  }

  /**
   * Comprueba que detalle-facturas-service responde su /salud (para /api/facturas/salud). Lanza si no responde
   * o si responde un código de error. No escribe en el log: la franja lo pide cada 5 s y llenaría el log.
   * @param limiteMs al pasar este tiempo se cancela la petición (el mismo límite que Redis y PostgreSQL).
   */
  async salud(limiteMs: number): Promise<void> {
    const respuesta = await fetch(`${this.config.detalleUrl}/api/detalle-facturas/salud`, {
      signal: AbortSignal.timeout(limiteMs),
    });
    // Se lee el cuerpo para liberar la conexión, aunque no se use.
    await respuesta.arrayBuffer();
    if (!respuesta.ok) throw new Error(`detalle-facturas-service respondió ${respuesta.status}`);
  }

  /** Pide a detalle-facturas-service las líneas de la factura `id`. Nunca lanza. */
  async obtenerLineas(id: number): Promise<ResultadoDetalle> {
    const ruta = `/api/detalle-facturas/${id}`;
    const limite = this.config.detalleTimeoutMs;
    const inicio = performance.now();
    /** Milisegundos desde que empezó la llamada. */
    const transcurrido = () => Math.round(performance.now() - inicio);

    /** Arma el resultado "no disponible" y escribe la línea de aviso en el log. */
    const noDisponible = (motivo: MotivoNoDisponible, estado: number | null, detalleLog: string): ResultadoDetalle => {
      const msLlamada = transcurrido();
      this.logger.warn(`GET ${ruta} → ${detalleLog.replace('{ms}', String(msLlamada))}`);
      return { disponible: false, motivo, mensaje: mensajeDe(motivo, limite), ruta, estado, msLlamada };
    };

    try {
      // La señal cancela la petición (y la lectura del cuerpo) al pasar el límite: no quedan conexiones colgadas.
      const respuesta = await fetch(`${this.config.detalleUrl}${ruta}`, { signal: AbortSignal.timeout(limite) });

      // 404: el detalle dice que esa factura no tiene líneas. No es un error del sistema.
      if (respuesta.status === 404) return noDisponible('sin-lineas', 404, '404 en {ms} ms');
      // 500, 502…: el detalle está encendido pero algo le falló (por ejemplo, PostgreSQL caído).
      if (!respuesta.ok) return noDisponible('error', respuesta.status, `${respuesta.status} en {ms} ms`);

      // 200: se comprueba que el cuerpo y las cabeceras tengan la forma esperada antes de usarlos.
      const cuerpo: unknown = await respuesta.json();
      const origen = respuesta.headers.get('X-Origen-Dato');
      const ms = Number(respuesta.headers.get('X-Tiempo-Ms'));
      if (!esDetalle(cuerpo) || (origen !== 'redis' && origen !== 'postgres') || !Number.isFinite(ms)) {
        return noDisponible('error', respuesta.status, 'respuesta no válida en {ms} ms');
      }

      const msLlamada = transcurrido();
      this.logger.log(`GET ${ruta} → ${respuesta.status} en ${msLlamada} ms`);
      return {
        disponible: true,
        lineas: cuerpo.lineas,
        totalLineas: cuerpo.totalLineas,
        origen,
        ms,
        ruta,
        estado: 200,
        msLlamada,
      };
    } catch (error) {
      // AbortSignal.timeout cancela con un error llamado "TimeoutError" (también si vence leyendo el cuerpo).
      if (error instanceof Error && error.name === 'TimeoutError') {
        return noDisponible('tiempo-agotado', null, `tiempo agotado (${limite} ms)`);
      }
      // fetch lanza TypeError cuando no hay conexión: servicio apagado (ECONNREFUSED), nombre que no resuelve…
      if (error instanceof TypeError) return noDisponible('inaccesible', null, 'inaccesible en {ms} ms');
      // Cualquier otra cosa (por ejemplo, un JSON roto): el detalle respondió algo que no se puede leer.
      return noDisponible('error', null, 'respuesta no válida en {ms} ms');
    }
  }
}

/** Mensajes para el usuario (data-model §2). */
function mensajeDe(motivo: MotivoNoDisponible, limiteMs: number): string {
  switch (motivo) {
    case 'inaccesible':
      return 'El servicio de detalle no responde (apagado o inaccesible)';
    case 'tiempo-agotado':
      return `El servicio de detalle tardó más de ${limiteMs} ms`;
    case 'error':
      return 'El servicio de detalle respondió con un error';
    case 'sin-lineas':
      return 'La factura no tiene líneas';
  }
}

/** Validación mínima del cuerpo: `lineas` es una lista y `totalLineas` un número. */
function esDetalle(cuerpo: unknown): cuerpo is DetalleFacturaDto {
  if (typeof cuerpo !== 'object' || cuerpo === null) return false;
  const c = cuerpo as Record<string, unknown>;
  return Array.isArray(c.lineas) && typeof c.totalLineas === 'number';
}
