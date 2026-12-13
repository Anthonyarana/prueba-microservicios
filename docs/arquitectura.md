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
  │ :5173        │        │ │              │ /api/detalle-  ├──────────────────┤  │
  └──────────────┘        │ │              │───facturas────▶│ detalle-facturas-│  │
                          │ └──────────────┘                │ service :3002    │  │
                          │                                 │ (order_details)  │  │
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
cada uno lee solo sus tablas y guarda sus claves con su propio prefijo. **No se llaman entre sí**: el frontend
pide la cabecera (`facturas-service`) y las líneas (`detalle-facturas-service`) a la vez y las junta.

## Reglas de comunicación

| Origen | Destino | Puerto | Permitido |
|---|---|---|---|
| Host | VM 1 (gateway) | 80 | Sí |
| Host | VM 1, 2, 3 | 22 (SSH) | Sí |
| Host | VM 2 Redis / VM 3 PostgreSQL | 6379 / 5432 | **No** (firewall) |
| VM 1 (los 2 contenedores) | VM 2 Redis | 6379 | Sí, con contraseña |
| VM 1 (los 2 contenedores) | VM 3 PostgreSQL | 5432 | Sí, usuario `nw_lector` (solo lectura) |
| Un microservicio | El otro microservicio | — | **No** (sin llamadas entre microservicios) |

## Rutas

| Ruta pública (VM) | Ruta en desarrollo (host) | Microservicio | Qué devuelve |
|---|---|---|---|
| `GET http://192.168.56.10/api/facturas?pagina=1&tamano=20&buscar=` | `http://localhost:3001/api/facturas?...` | facturas | Listado de facturas (`orders`) con cliente y total |
| `GET http://192.168.56.10/api/facturas/{id}` | `http://localhost:3001/api/facturas/{id}` | facturas | Cabecera de la factura (fechas, cliente, destino, flete) |
| `GET http://192.168.56.10/api/facturas/salud` | `http://localhost:3001/api/facturas/salud` | facturas | Estado de Redis y PostgreSQL + nº de facturas |
| `GET http://192.168.56.10/api/detalle-facturas/{id}` | `http://localhost:3002/api/detalle-facturas/{id}` | detalle | Líneas de la factura (`order_details` + `products`) y su total |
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
cabecera desde Redis y las líneas desde PostgreSQL. El panel de detalle muestra una insignia para cada una.
