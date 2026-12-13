// SOLO aquí van las consultas SQL de este servicio. SELECT parametrizado ($1): nunca se concatena texto del usuario.
// Este microservicio solo lee order_details (con el nombre del producto de products).
import { Inject, Injectable } from '@nestjs/common';
import { PostgresService } from '../postgres/postgres.service.js';
import type { LineaFacturaDto } from './dto/detalle-factura.dto.js';

/** `real` y `numeric` de PostgreSQL → number con 2 decimales. */
export function aDosDecimales(valor: string | number): number {
  // pg devuelve numeric como texto ("168.00"): se pasa a número y se redondea a centavos.
  return Math.round(Number(valor) * 100) / 100;
}

/** Una fila de SQL_LINEAS, tal como la devuelve PostgreSQL (columnas de Northwind, en inglés). */
interface FilaLinea {
  product_id: number;
  product_name: string;
  unit_price: number | string;
  quantity: number;
  discount: number | string;
  subtotal: string;
}

/** Fila de la base (inglés, snake_case) → DTO que ve el frontend (español, camelCase, 2 decimales). */
export function mapearLinea(f: FilaLinea): LineaFacturaDto {
  return {
    productId: f.product_id,
    producto: f.product_name,
    precioUnitario: aDosDecimales(f.unit_price),
    cantidad: f.quantity,
    descuento: aDosDecimales(f.discount),
    subtotal: aDosDecimales(f.subtotal),
  };
}

// Líneas de una factura con el nombre del producto y su subtotal. $1 = número de orden.
// subtotal = precio × cantidad × (1 − descuento), redondeado a 2 decimales.
export const SQL_LINEAS = `
SELECT od.product_id, p.product_name, od.unit_price, od.quantity, od.discount,
       ROUND((od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS subtotal
FROM order_details od
JOIN products p ON p.product_id = od.product_id
WHERE od.order_id = $1::int
ORDER BY od.product_id`;

/** Acceso a Northwind: ejecuta la consulta y devuelve DTO. No sabe nada de Redis. */
@Injectable()
export class DetalleRepository {
  constructor(@Inject(PostgresService) private readonly pg: PostgresService) {}

  /** Líneas de detalle de una factura (vacío si el número de orden no existe). */
  async obtenerLineas(id: number): Promise<LineaFacturaDto[]> {
    const filas = await this.pg.consultar<FilaLinea>(SQL_LINEAS, [id]);
    return filas.map(mapearLinea);
  }
}
