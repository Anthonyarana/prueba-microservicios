# Arquitectura del laboratorio

## Máquinas y red

Red **Host-Only** de VirtualBox `192.168.56.0/24` (el host Windows es `192.168.56.1`).
Cada VM tiene además un adaptador **NAT** para salir a internet (apt, Docker Hub, GitHub).

```
  Host Windows             VM 1 vm-backend 192.168.56.10
  192.168.56.1            ┌──────────────────────────────────────────────────────┐
  ┌──────────────┐  HTTP  │ ┌──────────────┐ /api/facturas  ┌──────────────────┐  │
  │ Frontend     │───────▶│ │ Gateway Nginx│───────────────▶│ facturas-service │  │
  │ React (Vite) │  :80   │ │     :80      │                │  :3001 (orders)  │  │
  │ :5173        │        │ │              │                └────────┬─────────┘  │
  └──────────────┘        │ │              │       llamada interna HTTP │ (sin     │
                          │ │              │       DETALLE_FACTURAS_URL ▼  Nginx)  │
                          │ │              │ /api/detalle-  ┌──────────────────┐  │
                          │ │              │───facturas────▶│ detalle-facturas-│  │
                          │ └──────────────┘   (solo salud  │ service :3002    │  │
                          │                    y curl)      │ (order_details)  │  │
                          │                                 └────────┬─────────┘  │
                          └──────────────────────────────────────────┼────────────┘
                                   ┌─────────────────────────────────┴──────────┐
                                   ▼                                            ▼
                    ┌──────────────────────────┐   ┌───────────────────────────┐
                    │ VM 2 vm-redis            │   │ VM 3 vm-postgres          │
                    │ 192.168.56.11:6379       │   │ 192.168.56.12:5432        │
                    │ caché fact:* y detfact:* │   │ base northwind (lectura)  │
                    └──────────────────────────┘   └───────────────────────────┘
```

Los dos microservicios usan **el mismo** Redis y **el mismo** PostgreSQL (mismo usuario `nw_lector`), pero
cada uno lee solo sus tablas y guarda sus claves con su propio prefijo.

**Se comunican entre sí** (principio X de la constitución, funcionalidad `specs/003-comunicacion-microservicios`).
Al abrir una factura, el frontend hace **una** petición a `facturas-service` (`GET /api/facturas/{id}`), que:

1. Obtiene la cabecera (Redis `fact:cab:{id}` o PostgreSQL). Si la factura no existe → 404, sin llamar al detalle.
2. Llama por HTTP a `detalle-facturas-service` (`GET /api/detalle-facturas/{id}`) dentro de la VM 1, **sin pasar
   por Nginx**: `http://detalle-facturas-service:3002` (red interna de Docker) o `http://127.0.0.1:3002` (sin Docker).
3. Responde cabecera + líneas, con el origen y el tiempo de cada parte y lo que tardó la llamada interna.

| Qué le pasa al detalle | Respuesta de `facturas-service` | Lo que ve el usuario |
|---|---|---|
| Responde bien | 200, líneas `disponible: true` | Cabecera, líneas y 3 insignias |
| Apagado o inaccesible | 200, `motivo: inaccesible` | Cabecera + aviso ámbar con "Reintentar" |
| Tarda más de 2 s (`DETALLE_TIMEOUT_MS`) | 200 a los ~2 s, `motivo: tiempo-agotado` | Igual, con "tardó más de 2000 ms" |
| Responde 5xx o algo no válido | 200, `motivo: error` | Igual |
| 404 (factura sin líneas) | 200, `motivo: sin-lineas` | Aviso sin "Reintentar" |

Si el que se apaga es `facturas-service`, no se puede abrir la factura, pero `detalle-facturas-service` sigue
sano y responde por su ruta: la dependencia es **en un solo sentido** (el detalle no llama a nadie). No hay
reintentos ni caché de la respuesta completa: cada servicio cachea solo lo suyo. Cada llamada interna deja una
línea en el log de `facturas-service` (`[DetalleCliente] GET /api/detalle-facturas/10248 → 200 en 12 ms`, sin
datos de clientes), y su `/salud` incluye `detalle: { ok, ms, host }`.

## Reglas de comunicación

| Origen | Destino | Puerto | Permitido |
|---|---|---|---|
| Host | VM 1 (gateway) | 80 | Sí |
| Host | VM 1, 2, 3 | 22 (SSH) | Sí |
| Host | VM 2 Redis / VM 3 PostgreSQL | 6379 / 5432 | **No** (firewall) |
| VM 1 (los 2 contenedores) | VM 2 Redis | 6379 | Sí, con contraseña |
| VM 1 (los 2 contenedores) | VM 3 PostgreSQL | 5432 | Sí, usuario `nw_lector` (solo lectura) |
| `facturas-service` | `detalle-facturas-service` (misma VM 1) | 3002 | **Sí**, por HTTP sin pasar por Nginx, límite 2 s |
| `detalle-facturas-service` | `facturas-service` | 3001 | **No** (dependencia en un solo sentido) |

## Rutas

| Ruta pública (VM) | Ruta en desarrollo (host) | Microservicio | Qué devuelve |
|---|---|---|---|
| `GET http://192.168.56.10/api/facturas?pagina=1&tamano=20&buscar=` | `http://localhost:3001/api/facturas?...` | facturas | Listado de facturas (`orders`) con cliente y total |
| `GET http://192.168.56.10/api/facturas/{id}` | `http://localhost:3001/api/facturas/{id}` | facturas (+ llamada al detalle) | Factura completa: cabecera + líneas (o el motivo de que no estén) + tiempo de la llamada interna |
| `GET http://192.168.56.10/api/facturas/salud` | `http://localhost:3001/api/facturas/salud` | facturas | Estado de Redis, PostgreSQL y `detalle-facturas-service` + nº de facturas |
| `GET http://192.168.56.10/api/detalle-facturas/{id}` | `http://localhost:3002/api/detalle-facturas/{id}` | detalle | Líneas de la factura (`order_details` + `products`) y su total. La usa `facturas-service` (por dentro) y se puede probar con `curl` |
| `GET http://192.168.56.10/api/detalle-facturas/salud` | `http://localhost:3002/api/detalle-facturas/salud` | detalle | Estado de Redis y PostgreSQL + nº de líneas |
| `GET http://192.168.56.10/api/gateway/salud` | — | — | El gateway responde (solo en VMs) |

## Datos: Northwind (PostgreSQL)

Script: `northwind.sql` de https://github.com/pthom/northwind_psql (830 órdenes, 2155 líneas de detalle).
Columnas usadas:

| Tabla | Columnas | La lee |
|---|---|---|
| `orders` | `order_id`, `customer_id`, `employee_id`, `order_date`, `required_date`, `shipped_date`, `ship_via`, `freight`, `ship_name`, `ship_city`, `ship_country` | facturas |
| `order_details` | `order_id`, `product_id`, `unit_price`, `quantity`, `discount` | detalle (y facturas, solo para el total del listado) |
| `customers` | `customer_id`, `company_name` | facturas |
| `products` | `product_id`, `product_name` | detalle |

Total de una factura = `SUM(unit_price * quantity * (1 - discount))` de sus líneas (+ `freight` mostrado aparte).

## Patrón cache-aside (lectura)

1. El microservicio (cualquiera de los dos) busca la clave en Redis.
2. Si está (**hit**): responde con `X-Origen-Dato: redis`.
3. Si no está (**miss**): ejecuta el `SELECT` en PostgreSQL, guarda el resultado en Redis con TTL y responde
   con `X-Origen-Dato: postgres`.
4. Si Redis no responde: registra una advertencia y responde desde PostgreSQL (nunca error 500 por Redis).

## Claves de Redis

| Clave | Microservicio | TTL | Contenido |
|---|---|---|---|
| `fact:lista:p{pagina}:t{tamano}:q{buscar}` | facturas | `CACHE_TTL_SEGUNDOS` (60 s) | Página del listado. `buscar` va recortado y en minúsculas (`" ANA "` → `qana`); sin búsqueda, `q` queda vacío. No se guardan páginas vacías. |
| `fact:cab:{orderId}` | facturas | `CACHE_TTL_SEGUNDOS` (60 s) | Cabecera de una factura. Una factura inexistente (404) no se guarda. |
| `detfact:item:{orderId}` | detalle | `CACHE_TTL_SEGUNDOS` (60 s) | Líneas y total de una factura. Sin líneas (404) no se guarda. |

Como cabecera y líneas se guardan en claves distintas, pueden venir de orígenes distintos: por ejemplo, la
cabecera desde Redis y las líneas desde PostgreSQL. La factura completa trae el origen de cada parte
(`X-Origen-Dato` para la cabecera y `X-Origen-Lineas` para las líneas) y el panel muestra una insignia para cada
una, más "Llamada interna · N ms" (`X-Tiempo-Llamada-Ms`). La respuesta completa **no** se guarda en Redis.
