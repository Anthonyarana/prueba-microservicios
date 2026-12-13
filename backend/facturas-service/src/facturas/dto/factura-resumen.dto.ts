// DTO de salida del listado: forma exacta del JSON que recibe el frontend en GET /api/facturas.

/** Fila del listado de facturas. Mismos campos que FacturaResumen en frontend/src/tipos/facturas.ts. */
export interface FacturaResumenDto {
  /** Número de orden (order_id). */
  orderId: number;
  /** YYYY-MM-DD */
  fecha: string;
  /** Código del cliente, p. ej. "VINET". */
  clienteId: string;
  /** Nombre del cliente: nunca se escribe en logs. */
  cliente: string;
  /** País de envío (ship_country). */
  pais: string;
  /** Costo del envío (freight), 2 decimales. */
  flete: number;
  /** Suma de las líneas con descuento, 2 decimales, sin flete. */
  total: number;
}

/** Respuesta de GET /api/facturas. */
export interface ListaFacturasDto {
  /** Facturas de la página pedida. */
  datos: FacturaResumenDto[];
  /** Total de facturas que cumplen la búsqueda (en todas las páginas). */
  total: number;
  /** Página devuelta. */
  pagina: number;
  /** Facturas por página. */
  tamano: number;
}
