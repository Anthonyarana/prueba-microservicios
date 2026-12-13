// Tipos del frontend. Deben coincidir EXACTAMENTE con los DTO de los 2 microservicios:
// backend/facturas-service/src/facturas/dto y backend/detalle-facturas-service/src/detalle/dto.

/** Fila del listado de facturas (tabla `orders` + total calculado desde `order_details`). */
export interface FacturaResumen {
  /** Número de orden. */
  orderId: number
  /** Fecha del pedido en formato YYYY-MM-DD. */
  fecha: string
  /** Código del cliente, p. ej. "VINET". */
  clienteId: string
  /** Nombre del cliente. */
  cliente: string
  /** País de envío. */
  pais: string
  /** Costo del envío. */
  flete: number
  /** Suma de precio × cantidad × (1 − descuento) de sus líneas, 2 decimales, sin flete. */
  total: number
}

/** Respuesta de GET /api/facturas. */
export interface ListaFacturas {
  datos: FacturaResumen[]
  /** Número de facturas que cumplen el filtro (830 sin filtro). */
  total: number
  /** Página devuelta (desde 1). */
  pagina: number
  /** Facturas por página. */
  tamano: number
}

/** Respuesta de GET /api/facturas/:id (facturas-service): cabecera de una factura. */
export interface CabeceraFactura {
  orderId: number
  fecha: string
  fechaRequerida: string
  /** null = todavía no se ha enviado. */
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
  /** precio × cantidad × (1 − descuento). */
  subtotal: number
}

/** Respuesta de GET /api/detalle-facturas/:id (detalle-facturas-service): líneas de una factura. */
export interface LineasDeFactura {
  orderId: number
  lineas: LineaFactura[]
  /** Suma de los subtotales (sin flete). */
  totalLineas: number
}

/** Estado de Redis o PostgreSQL visto por un microservicio. */
export interface EstadoConexion {
  /** true = responde. */
  ok: boolean
  /** Tiempo de la comprobación; null si no responde. */
  ms: number | null
  /** IP:puerto, sin contraseña. */
  host: string
}

/** Respuesta de /salud, común a los 2 microservicios. */
interface SaludBase {
  servicio: string
  /** 'host' en el Entregable 1, 'VM1' en la fase VMs. */
  entorno: string
  redis: EstadoConexion
}

/** GET /api/facturas/salud: PostgreSQL incluye el número de facturas (demuestra que se puede leer orders). */
export interface SaludFacturas extends SaludBase {
  postgres: EstadoConexion & { facturas: number | null }
}

/** GET /api/detalle-facturas/salud: PostgreSQL incluye el número de líneas (lee order_details). */
export interface SaludDetalle extends SaludBase {
  postgres: EstadoConexion & { lineas: number | null }
}

/** De dónde vino un dato: caché (Redis) o base de datos (PostgreSQL). */
export type Origen = 'redis' | 'postgres'

/** Dato acompañado de su origen y del tiempo de respuesta en milisegundos. */
export interface ConOrigen<T> {
  datos: T
  origen: Origen
  ms: number
}
