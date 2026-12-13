// DTO de salida del detalle: forma exacta del JSON que recibe el frontend en GET /api/facturas/:id.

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

/** Respuesta de GET /api/facturas/:id. */
export interface FacturaDetalleDto {
  /** Datos generales de la factura. */
  factura: CabeceraFacturaDto;
  /** Productos de la factura. */
  lineas: LineaFacturaDto[];
  /** Suma de los subtotales (total de la factura, sin flete). */
  totalLineas: number;
}
