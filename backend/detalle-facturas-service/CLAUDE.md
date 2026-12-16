# detalle-facturas-service (order_details de Northwind)

Microservicio NestJS **de solo lectura**. Devuelve las **líneas de detalle** de una factura (`order_details`
con el nombre del producto de `products`) y su total, con caché en Redis (patrón cache-aside).

Es el segundo microservicio del laboratorio. El primero, `facturas-service`, da el listado y la cabecera
(`orders`) y **llama a este servicio** (`GET /api/detalle-facturas/:id`) para armar la factura completa. Este
servicio **no llama a nadie** (dependencia en un solo sentido, principio X). El navegador solo le pide su `/salud`.

| Entorno | Corre en | PostgreSQL | Redis |
|---|---|---|---|
| Desarrollo | Host, `npm run start:dev`, puerto **3002** | `localhost:5433` (Docker Desktop) | `localhost:6379` (Docker Desktop) |
| Laboratorio | VM 1, contenedor detrás de Nginx | `192.168.56.12:5432` (VM 3) | `192.168.56.11:6379` (VM 2) |

## Estructura

Igual que `facturas-service` (config, postgres, redis, cache, salud), con el módulo `src/detalle/`:

```
src/detalle/detalle.controller.ts   ← GET /:id, valida el id, cabeceras X-Origen-Dato y X-Tiempo-Ms
src/detalle/detalle.service.ts      ← clave detfact:item:{id}, TTL, 404 si no hay líneas
src/detalle/detalle.repository.ts   ← SOLO aquí va el SQL (SQL_LINEAS)
src/detalle/dto/detalle-factura.dto.ts
```

## Endpoints

| Método y ruta | Respuesta | Caché |
|---|---|---|
| `GET /api/detalle-facturas/:id` | `{ orderId, lineas: [{ productId, producto, precioUnitario, cantidad, descuento, subtotal }], totalLineas }` o 404 | `detfact:item:{id}` |
| `GET /api/detalle-facturas/salud` | `{ servicio, entorno, redis: { ok, ms, host }, postgres: { ok, ms, host, lineas } }` | — |

## Variables de entorno

Las mismas que `facturas-service`; solo cambia `PORT` en el host (`3002`). En la VM 1 ambos contenedores
leen el mismo `backend/.env`.

## Reglas para Claude

- Solo `SELECT` sobre `order_details` y `products`, parametrizado, en `detalle.repository.ts`.
- Claves de Redis con prefijo `detfact:` y siempre con TTL. Si Redis falla, se responde desde PostgreSQL.
- No guardar en caché resultados vacíos ni 404. No registrar en logs datos de clientes.
- No llamar a `facturas-service` (la dependencia es en un solo sentido).
- El contrato de `GET /api/detalle-facturas/:id` (cuerpo y cabeceras `X-Origen-Dato`/`X-Tiempo-Ms`) lo usa
  `facturas-service`, que tiene una copia de `LineaFacturaDto`: no lo cambies sin cambiar también allí.

## Comandos

```powershell
cd backend/detalle-facturas-service
copy .env.example .env      # y completar contraseñas (las mismas que facturas-service)
npm install
npm run start:dev           # http://localhost:3002/api/detalle-facturas/10248
npm run build
npm test
```
