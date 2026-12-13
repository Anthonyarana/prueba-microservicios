# facturas-service (orders de Northwind)

Microservicio NestJS **de solo lectura**. Consulta las facturas (`orders`): el listado y la cabecera de cada
una, en PostgreSQL (base `northwind`) con caché en Redis (patrón cache-aside).

Las **líneas** de una factura (`order_details`) las da el otro microservicio, `detalle-facturas-service`
(ver su `CLAUDE.md`). **No se llaman entre sí**: el frontend pide a cada uno lo suyo. Aquí `order_details`
solo se usa para calcular el total de cada factura en el listado.

| Entorno | Corre en | PostgreSQL | Redis |
|---|---|---|---|
| Desarrollo | Host, `npm run start:dev`, puerto 3001 | `localhost:5433` (Docker Desktop) | `localhost:6379` (Docker Desktop) |
| Laboratorio | VM 1, contenedor detrás de Nginx | `192.168.56.12:5432` (VM 3) | `192.168.56.11:6379` (VM 2) |

El código es el mismo: solo cambian las variables de entorno.

## Stack

NestJS + TypeScript estricto · `pg` (node-postgres, SQL explícito) · `ioredis` · `class-validator` ·
pruebas con Jest (las que trae Nest). **Sin ORM**: el docente pide ver el `SELECT`.

## Estructura

```
backend/facturas-service/
  Dockerfile
  .env.example                 ← variables para desarrollo en el host
  src/main.ts                  ← prefijo global 'api/facturas', CORS, exposedHeaders, ValidationPipe
  src/config/configuracion.ts  ← lee y valida variables; si falta una, no arranca y dice cuál
  src/postgres/postgres.service.ts   ← Pool de pg (max 10), método consultar(sql, params)
  src/redis/redis.service.ts         ← ioredis con maxRetriesPerRequest: 1, enableOfflineQueue: false
  src/cache/cache.service.ts         ← obtenerOCargar(clave, ttl, cargador) → { datos, origen }
  src/facturas/facturas.controller.ts
  src/facturas/facturas.service.ts
  src/facturas/facturas.repository.ts   ← SOLO aquí van las consultas SQL
  src/facturas/dto/                     ← ListarFacturasQueryDto, FacturaResumenDto, CabeceraFacturaDto
  src/salud/salud.controller.ts
  test/
```

## Variables de entorno

| Variable | Desarrollo (host) | Laboratorio (VM 1) |
|---|---|---|
| `PORT` | `3001` | `3001` |
| `DATABASE_URL` | `postgresql://nw_lector:<clave>@localhost:5433/northwind` | `postgresql://nw_lector:<clave>@192.168.56.12:5432/northwind` |
| `REDIS_URL` | `redis://:<clave>@localhost:6379` | `redis://:<clave>@192.168.56.11:6379` |
| `CORS_ORIGIN` | `http://localhost:5173` | `http://localhost:5173` |
| `CACHE_TTL_SEGUNDOS` | `60` | `60` |
| `NOMBRE_ENTORNO` | `host` | `VM1` (se muestra en `/salud`) |

## Endpoints

| Método y ruta | Respuesta | Caché |
|---|---|---|
| `GET /api/facturas?pagina=1&tamano=20&buscar=` | `{ datos: FacturaResumen[], total, pagina, tamano }`. `buscar` filtra por nombre de cliente o número de orden. Orden: `order_date DESC, order_id DESC`. | `fact:lista:p{pagina}:t{tamano}:q{buscar}` |
| `GET /api/facturas/:id` | Cabecera: `{ orderId, fecha, fechaRequerida, fechaEnvio, clienteId, cliente, enviarA, ciudad, pais, flete }` o 404. Sin líneas. | `fact:cab:{id}` |
| `GET /api/facturas/salud` | `{ servicio, entorno, redis: { ok, ms, host }, postgres: { ok, ms, host, facturas } }` | — |

Toda respuesta de datos lleva las cabeceras `X-Origen-Dato: redis | postgres` y `X-Tiempo-Ms`.
`pagina` ≥ 1, `tamano` entre 1 y 100, `id` entero positivo: validar con DTO.

## Consultas de referencia (Northwind de pthom/northwind_psql)

Listado (con total calculado desde el detalle):

```sql
SELECT o.order_id, o.order_date, o.customer_id, c.company_name, o.ship_country, o.freight,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS total
FROM orders o
JOIN customers c      ON c.customer_id = o.customer_id
JOIN order_details od ON od.order_id   = o.order_id
WHERE ($1::text IS NULL OR c.company_name ILIKE '%' || $1 || '%' OR o.order_id::text = $1)
GROUP BY o.order_id, c.company_name
ORDER BY o.order_date DESC, o.order_id DESC
LIMIT $2 OFFSET $3;
```

Cabecera de una factura: `SQL_CABECERA` en `facturas.repository.ts` (`orders` + `customers`, `WHERE o.order_id = $1`).
La consulta del detalle (`order_details` + `products`) está en `detalle-facturas-service`.

Comprueba los nombres de columnas con `\d orders` y `\d order_details` antes de implementar.

## Reglas para Claude

- Solo `SELECT`. El usuario `nw_lector` no tiene permiso de escritura: no intentes `INSERT`/`UPDATE`/`DELETE`.
- Todo SQL en `facturas.repository.ts`, parametrizado. Nunca concatenar texto del usuario.
- Claves de Redis con prefijo `fact:` (el prefijo `detfact:` es del otro microservicio).
- No llamar a `detalle-facturas-service` desde aquí.
- La lógica de caché solo en `cache.service.ts`; si Redis falla → advertencia en log y respuesta desde PostgreSQL.
- No guardar en caché resultados vacíos ni 404.
- No registrar en logs nombres de clientes ni direcciones.
- Convertir `real`/`numeric` a `number` con 2 decimales en los DTO.
- `main.ts`: `app.setGlobalPrefix('api/facturas')`, `app.enableCors({ origin: process.env.CORS_ORIGIN,
  exposedHeaders: ['X-Origen-Dato', 'X-Tiempo-Ms'] })`.

## Dockerfile

Multi-etapa sobre `node:lts-slim`: `npm ci`, `npm run build`; imagen final solo con `dist/` y dependencias
de producción. `CMD ["node", "dist/main.js"]`. Sin migraciones: la base ya existe.

## Crear el proyecto

La carpeta ya existe con este `CLAUDE.md`: **no la borres**. Genera el proyecto con
`npx @nestjs/cli new facturas-service --skip-git --package-manager npm` en una carpeta temporal y mueve
su contenido aquí, sin sobrescribir este archivo.

## Comandos

```powershell
cd backend/facturas-service
copy .env.example .env      # y completar contraseñas
npm install
npm run start:dev           # http://localhost:3001/api/facturas
npm run build
npm test
```
