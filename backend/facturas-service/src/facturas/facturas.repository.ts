// SOLO aquí van las consultas SQL. Todas son SELECT parametrizados ($1, $2…): nunca se concatena texto del usuario.
// Este microservicio lee orders (con customers). Las líneas de order_details las da detalle-facturas-service;
// aquí order_details solo se usa para calcular el total de cada factura en el listado.
import { Inject, Injectable } from '@nestjs/common';
import { PostgresService } from '../postgres/postgres.service.js';
import type { CabeceraFacturaDto } from './dto/factura-cabecera.dto.js';
import type { FacturaResumenDto } from './dto/factura-resumen.dto.js';

/** `real` y `numeric` de PostgreSQL → number con 2 decimales. */
export function aDosDecimales(valor: string | number): number {
  // pg devuelve numeric como texto ("440.00"): se pasa a número y se redondea a centavos.
  return Math.round(Number(valor) * 100) / 100;
}

/** Escapa \, % y _ para que el texto buscado se use literal dentro de ILIKE ... ESCAPE '\'. */
export function escaparPatronLike(texto: string): string {
  // Sin esto, buscar "%" devolvería todas las facturas, porque % es un comodín en ILIKE.
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// Filas tal como las devuelve PostgreSQL (nombres de columnas de Northwind, en inglés).

/** Una fila de SQL_LISTAR. */
interface FilaResumen {
  order_id: number;
  order_date: string;
  customer_id: string;
  company_name: string;
  ship_country: string;
  freight: number | string;
  total: string;
}

/** La fila de SQL_CABECERA. */
interface FilaCabecera {
  order_id: number;
  order_date: string;
  required_date: string;
  shipped_date: string | null;
  customer_id: string;
  company_name: string;
  ship_name: string;
  ship_city: string;
  ship_country: string;
  freight: number | string;
}

// Mapeadores: convierten una fila de la base (inglés, snake_case) en el DTO que ve el frontend
// (español, camelCase, números con 2 decimales).

/** Fila del listado → FacturaResumenDto. */
export function mapearResumen(f: FilaResumen): FacturaResumenDto {
  return {
    orderId: f.order_id,
    fecha: f.order_date,
    // customer_id es de tipo bpchar (rellenado con espacios): se recortan.
    clienteId: f.customer_id.trim(),
    cliente: f.company_name,
    pais: f.ship_country,
    flete: aDosDecimales(f.freight),
    total: aDosDecimales(f.total),
  };
}

/** Fila de la cabecera → CabeceraFacturaDto. */
export function mapearCabecera(f: FilaCabecera): CabeceraFacturaDto {
  return {
    orderId: f.order_id,
    fecha: f.order_date,
    fechaRequerida: f.required_date,
    // null si la factura todavía no se ha enviado.
    fechaEnvio: f.shipped_date,
    clienteId: f.customer_id.trim(),
    cliente: f.company_name,
    enviarA: f.ship_name,
    ciudad: f.ship_city,
    pais: f.ship_country,
    flete: aDosDecimales(f.freight),
  };
}

// Filtro común del listado y del conteo:
// $1 = patrón ILIKE ya escapado ('%texto%') o NULL; $2 = texto recortado para el número de orden exacto.
// Si $1 es NULL no se filtra nada; si no, vale el nombre del cliente que contenga el texto
// (sin distinguir mayúsculas) o el número de orden igual al texto.
const FILTRO_BUSCAR = `($1::text IS NULL OR c.company_name ILIKE $1 ESCAPE '\\' OR o.order_id::text = $2)`;

// Listado paginado de facturas (orders) con su total calculado desde las líneas (order_details):
// total = suma de precio × cantidad × (1 − descuento), redondeado a 2 decimales (sin flete).
// Orden: de la más reciente a la más antigua. $3 = cuántas filas (LIMIT), $4 = cuántas saltar (OFFSET).
export const SQL_LISTAR = `
SELECT o.order_id, o.order_date, o.customer_id, c.company_name, o.ship_country, o.freight,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS total
FROM orders o
JOIN customers c      ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id   = o.order_id
WHERE ${FILTRO_BUSCAR}
GROUP BY o.order_id, c.company_name
ORDER BY o.order_date DESC, o.order_id DESC
LIMIT $3 OFFSET $4`;

// Cuántas facturas cumplen el filtro (para "Página X de Y" y "N facturas").
export const SQL_CONTAR = `
SELECT count(*)::int AS total
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
WHERE ${FILTRO_BUSCAR}`;

// Cabecera de una factura: fechas, cliente, destino y flete. $1 = número de orden.
export const SQL_CABECERA = `
SELECT o.order_id, o.order_date, o.required_date, o.shipped_date, o.customer_id, c.company_name,
       o.ship_name, o.ship_city, o.ship_country, o.freight
FROM orders o
JOIN customers c ON c.customer_id = o.customer_id
WHERE o.order_id = $1::int`;

/** Parámetros $1 y $2 del filtro de búsqueda. */
function parametrosBuscar(buscar: string | null): [string | null, string | null] {
  // Sin búsqueda: ambos NULL (el filtro deja pasar todo).
  if (!buscar) return [null, null];
  // Con búsqueda: patrón "contiene" para el nombre y el texto tal cual para el número de orden.
  return [`%${escaparPatronLike(buscar)}%`, buscar];
}

/** Acceso a Northwind: ejecuta las consultas y devuelve DTO. No sabe nada de Redis. */
@Injectable()
export class FacturasRepository {
  constructor(@Inject(PostgresService) private readonly pg: PostgresService) {}

  /** Una página del listado de facturas. */
  async listarFacturas(
    buscar: string | null,
    limite: number,
    desplazamiento: number,
  ): Promise<FacturaResumenDto[]> {
    const filas = await this.pg.consultar<FilaResumen>(SQL_LISTAR, [
      ...parametrosBuscar(buscar),
      limite,
      desplazamiento,
    ]);
    return filas.map(mapearResumen);
  }

  /** Total de facturas que cumplen la búsqueda. */
  async contarFacturas(buscar: string | null): Promise<number> {
    const [fila] = await this.pg.consultar<{ total: number }>(SQL_CONTAR, parametrosBuscar(buscar));
    return fila?.total ?? 0;
  }

  /** Cabecera de una factura, o null si ese número de orden no existe. */
  async obtenerCabecera(id: number): Promise<CabeceraFacturaDto | null> {
    const [fila] = await this.pg.consultar<FilaCabecera>(SQL_CABECERA, [id]);
    return fila ? mapearCabecera(fila) : null;
  }
}
