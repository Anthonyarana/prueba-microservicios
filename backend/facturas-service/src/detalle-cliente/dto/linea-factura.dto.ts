// DTO de una línea de factura tal como la devuelve detalle-facturas-service (GET /api/detalle-facturas/:id).
// COPIA INTENCIONAL de backend/detalle-facturas-service/src/detalle/dto/detalle-factura.dto.ts: cada
// microservicio se construye y se despliega solo, sin código compartido. Si cambia allí, debe cambiar aquí.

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

/** Cuerpo de la respuesta de GET /api/detalle-facturas/:id (copia de DetalleFacturaDto del detalle). */
export interface DetalleFacturaDto {
  /** Número de orden al que pertenecen las líneas. */
  orderId: number;
  /** Productos de la factura. */
  lineas: LineaFacturaDto[];
  /** Suma de los subtotales (total de la factura, sin flete). */
  totalLineas: number;
}
