# Modelo de datos: Consulta de facturas de Northwind

Solo lectura. Las tablas de origen son de Northwind ([pthom/northwind_psql](https://github.com/pthom/northwind_psql)) y no
se modifican. Los DTO del backend (`backend/facturas-service/src/facturas/dto/`) y los tipos del frontend
(`frontend/src/tipos/facturas.ts`) tienen **exactamente** estos campos.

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

### FacturaDetalle (respuesta del detalle)

| Campo | Tipo | Regla |
|---|---|---|
| `factura` | CabeceraFactura | |
| `lineas` | LineaFactura[] | ordenadas por `productId` |
| `totalLineas` | number | suma de los `subtotal`, 2 decimales |

**CabeceraFactura**: `orderId` (number), `fecha` (string), `fechaRequerida` (string), `fechaEnvio` (string | null),
`clienteId` (string), `cliente` (string), `enviarA` (string, `ship_name`), `ciudad` (string), `pais` (string),
`flete` (number).

**LineaFactura**: `productId` (number), `producto` (string), `precioUnitario` (number, 2 decimales),
`cantidad` (number, entero), `descuento` (number, fracción de 0 a 1; el frontend lo muestra × 100 como %),
`subtotal` (number, `ROUND(precio*cantidad*(1-descuento),2)`).

### RespuestaSalud

| Campo | Tipo | Ejemplo |
|---|---|---|
| `servicio` | string | `"facturas-service"` |
| `entorno` | string | `"host"` (fase VMs: `"VM1"`) |
| `redis` | `{ ok: boolean, ms: number \| null, host: string }` | `{ ok: true, ms: 1, host: "localhost:6379" }` |
| `postgres` | `{ ok: boolean, ms: number \| null, host: string, facturas: number \| null }` | `{ ok: true, ms: 4, host: "localhost:5432", facturas: 830 }` |

`host` nunca incluye usuario ni contraseña.

### Metadatos de respuesta (cabeceras HTTP, no van en el cuerpo)

| Cabecera | Valores | En |
|---|---|---|
| `X-Origen-Dato` | `redis` \| `postgres` | listado y detalle |
| `X-Tiempo-Ms` | entero ≥ 0 | listado y detalle |
| `Cache-Control` | `no-store` | listado, detalle y salud |

En el frontend, el cliente HTTP las convierte en `{ datos, origen: 'redis' | 'postgres' | 'prueba', ms }`.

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
| `fact:item:{id}` | FacturaDetalle | `CACHE_TTL_SEGUNDOS` (60) | la factura existe |

No hay más estados: los datos son inmutables durante la demostración y la caché solo expira por TTL.
