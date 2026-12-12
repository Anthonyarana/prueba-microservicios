/** Fila del listado de facturas. Mismos campos que FacturaResumen en frontend/src/tipos/facturas.ts. */
export interface FacturaResumenDto {
  orderId: number;
  /** YYYY-MM-DD */
  fecha: string;
  clienteId: string;
  /** Nombre del cliente: nunca se escribe en logs. */
  cliente: string;
  pais: string;
  flete: number;
  /** Suma de las líneas con descuento, 2 decimales, sin flete. */
  total: number;
}

/** Respuesta de GET /api/facturas. */
export interface ListaFacturasDto {
  datos: FacturaResumenDto[];
  total: number;
  pagina: number;
  tamano: number;
}
