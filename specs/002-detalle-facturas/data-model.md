# Modelo de datos: Detalle de facturas de Northwind (microservicio 2)

Solo lectura. Las tablas de origen son de Northwind y no se modifican. Los DTO del backend
(`backend/detalle-facturas-service/src/detalle/dto/detalle-factura.dto.ts`) y los tipos del frontend
(`LineasDeFactura`, `LineaFactura` y `SaludDetalle` en `frontend/src/tipos/facturas.ts`) tienen **exactamente**
estos campos.

## Tablas de origen (columnas usadas)

| Tabla | Columna | Tipo PostgreSQL | Uso |
|---|---|---|---|
| `order_details` | `order_id` | smallint (PK compuesta, FK → orders) | Factura a la que pertenece la línea |
| | `product_id` | smallint (PK compuesta, FK → products) | Producto |
| | `unit_price` | real | Precio unitario |
| | `quantity` | smallint | Cantidad |
| | `discount` | real (0 a 1) | Descuento |
| `products` | `product_id`, `product_name` | smallint / varchar | Nombre del producto |

Relaciones: `order_details N—1 products`. La relación `orders 1—N order_details` existe en la base, pero este
servicio **no lee** `orders` (es la tabla de `facturas-service`).

Consulta única del servicio (`SQL_LINEAS` en `detalle.repository.ts`):

```sql
SELECT od.product_id, p.product_name, od.unit_price, od.quantity, od.discount,
       ROUND((od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS subtotal
FROM order_details od
JOIN products p ON p.product_id = od.product_id
WHERE od.order_id = $1::int
ORDER BY od.product_id
```

## Entidades de la API

### LineaFactura (una línea)

| Campo | Tipo | Origen | Regla |
|---|---|---|---|
| `productId` | number | `order_details.product_id` | entero positivo |
| `producto` | string | `products.product_name` | |
| `precioUnitario` | number | `order_details.unit_price` | 2 decimales |
| `cantidad` | number | `order_details.quantity` | entero |
| `descuento` | number | `order_details.discount` | fracción de 0 a 1; el frontend la muestra × 100 como % |
| `subtotal` | number | `ROUND(unit_price*quantity*(1-discount), 2)` | 2 decimales |

### LineasDeFactura (respuesta de `GET /api/detalle-facturas/:id`)

`DetalleFacturaDto` en el backend.

| Campo | Tipo | Regla |
|---|---|---|
| `orderId` | number | el número pedido |
| `lineas` | LineaFactura[] | al menos 1, ordenadas por `productId` |
| `totalLineas` | number | suma de los `subtotal`, 2 decimales; sin flete |

### SaludDetalle (respuesta de `GET /api/detalle-facturas/salud`)

| Campo | Tipo | Ejemplo |
|---|---|---|
| `servicio` | string | `"detalle-facturas-service"` |
| `entorno` | string | `"host"` (fase VMs: `"VM1"`) |
| `redis` | `{ ok: boolean, ms: number \| null, host: string }` | `{ ok: true, ms: 1, host: "localhost:6379" }` |
| `postgres` | `{ ok: boolean, ms: number \| null, host: string, lineas: number \| null }` | `{ ok: true, ms: 3, host: "localhost:5433", lineas: 2155 }` |

`host` nunca incluye usuario ni contraseña. Se diferencia de la salud de `facturas-service` en `servicio` y en que
cuenta `lineas` en lugar de `facturas`.

### Metadatos de respuesta (cabeceras HTTP, no van en el cuerpo)

| Cabecera | Valores | En |
|---|---|---|
| `X-Origen-Dato` | `redis` \| `postgres` | detalle |
| `X-Tiempo-Ms` | entero ≥ 0 | detalle |
| `Cache-Control` | `no-store` | detalle y salud |

En el frontend, el cliente HTTP las convierte en `{ datos, origen: 'redis' | 'postgres', ms }`.

## Validación de entrada

| Parámetro | Regla | Error |
|---|---|---|
| `:id` | entero, 1 ≤ id ≤ 2147483647 | 400 "id debe ser un entero positivo"; 404 "Detalle de factura no encontrado" si no tiene líneas |

## Entradas de caché (Redis)

| Clave | Valor (JSON) | TTL | Se guarda cuando |
|---|---|---|---|
| `detfact:item:{id}` | LineasDeFactura | `CACHE_TTL_SEGUNDOS` (60) | la factura tiene líneas |

Convive en el mismo Redis con las claves `fact:*` de `facturas-service`; ninguno de los dos lee las claves del otro.

## Ejemplos de referencia (Northwind estándar)

| Factura | Líneas | `totalLineas` |
|---|---|---|
| 10248 | 11 Queso Cabrales 14 × 12 = 168; 42 Singaporean Hokkien Fried Mee 9.8 × 10 = 98; 72 Mozzarella di Giovanni 34.8 × 5 = 174 | 440.00 |
| 10250 | 41 Jack's New England Clam Chowder 7.7 × 10 = 77; 51 Manjimup Dried Apples 42.4 × 35 × 0.85 = 1261.40; 65 Louisiana Fiery Hot Pepper Sauce 16.8 × 15 × 0.85 = 214.20 | 1552.60 |
| 99999 | — | 404 |
