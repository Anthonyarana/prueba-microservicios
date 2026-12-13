// DTO de salida de la cabecera: forma exacta del JSON que recibe el frontend en GET /api/facturas/:id.
// Las líneas de la factura (order_details) NO van aquí: las da el otro microservicio, detalle-facturas-service.

/** Cabecera de una factura (orders + customers). */
export interface CabeceraFacturaDto {
  /** Número de orden. */
  orderId: number;
  /** Fecha de la orden, YYYY-MM-DD. */
  fecha: string;
  /** Fecha en que el cliente la necesita. */
  fechaRequerida: string;
  /** Fecha de envío; null si todavía no se ha enviado. */
  fechaEnvio: string | null;
  /** Código del cliente. */
  clienteId: string;
  /** Nombre del cliente. */
  cliente: string;
  /** ship_name */
  enviarA: string;
  /** Ciudad de envío. */
  ciudad: string;
  /** País de envío. */
  pais: string;
  /** Costo del envío, 2 decimales. */
  flete: number;
}
