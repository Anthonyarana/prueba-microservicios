// DTO de salida de GET /api/facturas/:id: la factura completa. facturas-service pone la cabecera (orders)
// y pide las líneas a detalle-facturas-service por HTTP (principio X). Si el detalle falla, la factura se
// devuelve igual, con las líneas marcadas como no disponibles y el motivo (degradación, no fallo en cascada).
// Contrato: specs/003-comunicacion-microservicios/contracts/api-facturas-completa.md
import type { OrigenDato } from '../../cache/cache.service.js';
import type { LineaFacturaDto } from '../../detalle-cliente/dto/linea-factura.dto.js';
import type { CabeceraFacturaDto } from './factura-cabecera.dto.js';

/**
 * Por qué no hay líneas:
 * - inaccesible: el detalle está apagado, el puerto está cerrado o el nombre no resuelve.
 * - tiempo-agotado: no respondió dentro del límite (DETALLE_TIMEOUT_MS).
 * - error: respondió con un código de error (500, 502…) o con algo que no se puede leer.
 * - sin-lineas: respondió 404 (la factura no tiene líneas).
 */
export type MotivoNoDisponible = 'inaccesible' | 'tiempo-agotado' | 'error' | 'sin-lineas';

/** Las líneas llegaron: se copian tal cual, con el origen y el tiempo que informó el detalle. */
export interface LineasDisponibles {
  disponible: true;
  /** Productos de la factura (al menos uno). */
  lineas: LineaFacturaDto[];
  /** Suma de los subtotales, 2 decimales (sin flete). */
  totalLineas: number;
  /** Copiado de la cabecera X-Origen-Dato del detalle. */
  origen: OrigenDato;
  /** Copiado de la cabecera X-Tiempo-Ms del detalle: lo que tardó él en conseguir las líneas. */
  ms: number;
}

/** Las líneas no llegaron: se dice por qué, con un mensaje en español para el usuario. */
export interface LineasNoDisponibles {
  disponible: false;
  motivo: MotivoNoDisponible;
  mensaje: string;
}

/** Las líneas, o el motivo por el que no están. */
export type BloqueLineas = LineasDisponibles | LineasNoDisponibles;

/** Datos de la llamada de facturas-service a detalle-facturas-service. */
export interface LlamadaInterna {
  /** A quién se llamó. */
  servicio: 'detalle-facturas-service';
  /** Ruta llamada, sin host ni puerto: /api/detalle-facturas/{id}. */
  ruta: string;
  /** Código HTTP recibido; null si no hubo respuesta (inaccesible o tiempo agotado). */
  estado: number | null;
  /** Duración total de la llamada medida por facturas-service, en ms. */
  ms: number;
}

/** Respuesta de GET /api/facturas/:id. */
export interface FacturaCompletaDto {
  /** Cabecera de la factura (orders + customers). */
  cabecera: CabeceraFacturaDto;
  /** De dónde salió la cabecera (lo mismo que la cabecera HTTP X-Origen-Dato). */
  origenCabecera: OrigenDato;
  /** Milisegundos que tardó en conseguirse la cabecera. */
  msCabecera: number;
  /** Las líneas o el motivo por el que no están. */
  lineas: BloqueLineas;
  /** La llamada al otro microservicio. */
  llamada: LlamadaInterna;
}
