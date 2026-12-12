// Tipos del frontend. Deben coincidir EXACTAMENTE con los DTO de
// backend/facturas-service/src/facturas/dto (ver specs/001-consulta-facturas/data-model.md).

/** Fila del listado de facturas (tabla `orders` + total calculado desde `order_details`). */
export interface FacturaResumen {
  orderId: number
  /** Fecha del pedido en formato YYYY-MM-DD. */
  fecha: string
  clienteId: string
  cliente: string
  pais: string
  flete: number
  /** Suma de precio × cantidad × (1 − descuento) de sus líneas, 2 decimales, sin flete. */
  total: number
}

/** Respuesta de GET /api/facturas. */
export interface ListaFacturas {
  datos: FacturaResumen[]
  /** Número de facturas que cumplen el filtro (830 sin filtro). */
  total: number
  pagina: number
  tamano: number
}

/** Cabecera de una factura. */
export interface CabeceraFactura {
  orderId: number
  fecha: string
  fechaRequerida: string
  fechaEnvio: string | null
  clienteId: string
  cliente: string
  /** ship_name */
  enviarA: string
  ciudad: string
  pais: string
  flete: number
}

/** Línea de una factura (tabla `order_details`). */
export interface LineaFactura {
  productId: number
  producto: string
  precioUnitario: number
  cantidad: number
  /** Fracción de 0 a 1 (0.15 = 15 %). */
  descuento: number
  subtotal: number
}

/** Respuesta de GET /api/facturas/:id. */
export interface FacturaDetalle {
  factura: CabeceraFactura
  lineas: LineaFactura[]
  totalLineas: number
}

/** Respuesta de GET /api/facturas/salud. */
export interface RespuestaSalud {
  servicio: string
  /** 'host' en el Entregable 1, 'VM1' en la fase VMs, 'prueba' con datos de prueba. */
  entorno: string
  redis: { ok: boolean; ms: number | null; host: string }
  postgres: { ok: boolean; ms: number | null; host: string; facturas: number | null }
}

/** De dónde vino un dato: caché, base de datos o datos de prueba locales. */
export type Origen = 'redis' | 'postgres' | 'prueba'

/** Dato acompañado de su origen y del tiempo de respuesta en milisegundos. */
export interface ConOrigen<T> {
  datos: T
  origen: Origen
  ms: number
}
