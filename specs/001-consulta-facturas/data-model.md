# Modelo de datos: Consulta de facturas de Northwind

Solo lectura. Las tablas de origen son de Northwind ([pthom/northwind_psql](https://github.com/pthom/northwind_psql)) y no
se modifican. Los DTO del backend (`backend/facturas-service/src/facturas/dto/`) y los tipos del frontend
(`frontend/src/tipos/facturas.ts`) tienen **exactamente** estos campos.

> Enmienda 2026-12-15: `facturas-service` devuelve el listado y la **cabecera**. Las líneas (`LineaFactura`,
> `totalLineas`) pertenecen a `detalle-facturas-service`: ver
> [`specs/002-detalle-facturas/data-model.md`](../002-detalle-facturas/data-model.md).

## Tablas de origen (columnas usadas)

| Tabla | Columna | Tipo PostgreSQL | Uso |
|---|---|---|---|
| `orders` | `order_id` | smallint (PK) | Número de factura |
| | `customer_id` | bpchar(5) (FK → customers) | Cliente |
| | `order_date`, `required_date`, `shipped_date` | date (`shipped_date` puede ser NULL) | Fechas |
| | `freight` | real | Flete |
| | `ship_name`, `ship_city`, `ship_country` | varchar | Destino |
| `order_details` | `order_id`, `product_id` | smallint (PK compuesta) | Línea |
| | `unit_price` | real | Precio unitario |
| | `quantity` | smallint | Cantidad |
| | `discount` | real (0 a 1) | Descuento |
| `customers` | `customer_id`, `company_name` | bpchar / varchar | Nombre del cliente |
| `products` | `product_id`, `product_name` | smallint / varchar | Nombre del producto |

Relaciones: `orders 1—N order_details`, `orders N—1 customers`, `order_details N—1 products`.

## Entidades de la API

### FacturaResumen (fila del listado)

| Campo | Tipo | Origen | Regla |
|---|---|---|---|
| `orderId` | number | `orders.order_id` | entero positivo |
| `fecha` | string `YYYY-MM-DD` | `orders.order_date` | se muestra `dd/mm/aaaa` |
| `clienteId` | string | `orders.customer_id` | 5 caracteres |
| `cliente` | string | `customers.company_name` | no se escribe en logs |
| `pais` | string | `orders.ship_country` | |
| `flete` | number | `orders.freight` | 2 decimales |
| `total` | number | `ROUND(SUM(unit_price*quantity*(1-discount)),2)` | 2 decimales, sin flete |

### ListaFacturas (respuesta del listado)

| Campo | Tipo | Regla |
|---|---|---|
| `datos` | FacturaResumen[] | de 0 a `tamano` elementos, orden `fecha DESC, orderId DESC` |
| `total` | number | número de facturas que cumplen el filtro (830 sin filtro) |
| `pagina` | number | la pedida (≥ 1) |
| `tamano` | number | el pedido (1 a 100, 20 por defecto) |

### CabeceraFactura (respuesta de la cabecera)

Respuesta de `GET /api/facturas/:id` (`CabeceraFacturaDto` en `dto/factura-cabecera.dto.ts`).

| Campo | Tipo | Origen | Regla |
|---|---|---|---|
| `orderId` | number | `orders.order_id` | entero positivo |
| `fecha` | string `YYYY-MM-DD` | `orders.order_date` | |
| `fechaRequerida` | string `YYYY-MM-DD` | `orders.required_date` | |
| `fechaEnvio` | string \| null | `orders.shipped_date` | `null` si aún no se envió |
| `clienteId` | string | `orders.customer_id` | recortado (bpchar) |
| `cliente` | string | `customers.company_name` | no se escribe en logs |
| `enviarA` | string | `orders.ship_name` | no se escribe en logs |
| `ciudad` | string | `orders.ship_city` | |
| `pais` | string | `orders.ship_country` | |
| `flete` | number | `orders.freight` | 2 decimales |

El panel de detalle del frontend junta esta cabecera con `LineasDeFactura` de `detalle-facturas-service`.

*Antes de la separación existía `FacturaDetalle = { factura, lineas, totalLineas }`; ya no la devuelve este
servicio.*

### RespuestaSalud

| Campo | Tipo | Ejemplo |
|---|---|---|
| `servicio` | string | `"facturas-service"` |
| `entorno` | string | `"host"` (fase VMs: `"VM1"`) |
| `redis` | `{ ok: boolean, ms: number \| null, host: string }` | `{ ok: true, ms: 1, host: "localhost:6379" }` |
| `postgres` | `{ ok: boolean, ms: number \| null, host: string, facturas: number \| null }` | `{ ok: true, ms: 4, host: "localhost:5433", facturas: 830 }` |

`host` nunca incluye usuario ni contraseña.

### Metadatos de respuesta (cabeceras HTTP, no van en el cuerpo)

| Cabecera | Valores | En |
|---|---|---|
| `X-Origen-Dato` | `redis` \| `postgres` | listado y detalle |
| `X-Tiempo-Ms` | entero ≥ 0 | listado y detalle |
| `Cache-Control` | `no-store` | listado, detalle y salud |

En el frontend, el cliente HTTP las convierte en `{ datos, origen: 'redis' | 'postgres', ms }` (el origen `'prueba'` se retiró con el modo de datos de prueba).

## Validación de entrada (ListarFacturasQueryDto)

| Parámetro | Regla | Por defecto | Error |
|---|---|---|---|
| `pagina` | entero ≥ 1 | 1 | 400 |
| `tamano` | entero 1–100 | 20 | 400 |
| `buscar` | texto ≤ 100 caracteres; se recorta; vacío = sin filtro | vacío | 400 si es más largo |
| `:id` | entero positivo | — | 400 si no es numérico; 404 si no existe |

## Entradas de caché (Redis)

| Clave | Valor (JSON) | TTL | Se guarda cuando |
|---|---|---|---|
| `fact:lista:p{pagina}:t{tamano}:q{buscar normalizado}` | ListaFacturas | `CACHE_TTL_SEGUNDOS` (60) | `datos` no está vacío |
| `fact:cab:{id}` | CabeceraFactura | `CACHE_TTL_SEGUNDOS` (60) | la factura existe |

Las líneas se guardan aparte, con la clave `detfact:item:{id}` de `detalle-facturas-service`.

No hay más estados: los datos son inmutables durante la demostración y la caché solo expira por TTL.
