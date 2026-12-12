/** Cabecera de una factura (orders + customers). */
export interface CabeceraFacturaDto {
  orderId: number;
  fecha: string;
  fechaRequerida: string;
  fechaEnvio: string | null;
  clienteId: string;
  cliente: string;
  /** ship_name */
  enviarA: string;
  ciudad: string;
  pais: string;
  flete: number;
}

/** Línea de detalle (order_details + products). */
export interface LineaFacturaDto {
  productId: number;
  producto: string;
  precioUnitario: number;
  cantidad: number;
  /** Fracción de 0 a 1 (el frontend la muestra × 100 como %). */
  descuento: number;
  subtotal: number;
}

/** Respuesta de GET /api/facturas/:id. */
export interface FacturaDetalleDto {
  factura: CabeceraFacturaDto;
  lineas: LineaFacturaDto[];
  totalLineas: number;
}
