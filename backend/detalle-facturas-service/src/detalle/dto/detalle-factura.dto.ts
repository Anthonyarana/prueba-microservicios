// DTO de salida: forma exacta del JSON de GET /api/detalle-facturas/:id. Lo recibe facturas-service, que tiene una
// copia de LineaFacturaDto (src/detalle-cliente/dto/linea-factura.dto.ts): si cambia aquí, debe cambiar allí.

/** Línea de detalle (order_details + products). */
export interface LineaFacturaDto {
  /** Código del producto. */
  productId: number;
  /** Nombre del producto. */
  producto: string;
  /** Precio por unidad, 2 decimales. */
  precioUnitario: number;
  /** Unidades pedidas. */
  cantidad: number;
  /** Fracción de 0 a 1 (el frontend la muestra × 100 como %). */
  descuento: number;
  /** precio × cantidad × (1 − descuento), 2 decimales. */
  subtotal: number;
}

/** Respuesta de GET /api/detalle-facturas/:id. */
export interface DetalleFacturaDto {
  /** Número de orden al que pertenecen las líneas. */
  orderId: number;
  /** Productos de la factura. */
  lineas: LineaFacturaDto[];
  /** Suma de los subtotales (total de la factura, sin flete). */
  totalLineas: number;
}
