---
name: endpoint-cache-aside
description: Crea o modifica un endpoint de lectura en facturas-service o detalle-facturas-service (NestJS) aplicando el patrón cache-aside con Redis y PostgreSQL (Northwind), con SQL parametrizado y las cabeceras de demostración X-Origen-Dato y X-Tiempo-Ms. Usar al agregar o cambiar endpoints GET.
---

# Endpoint con cache-aside (solo lectura)

Hay dos microservicios con la misma estructura (controlador → servicio → repositorio, DTO en `dto/`):

| Microservicio | Tablas | Repositorio | Prefijo de claves |
|---|---|---|---|
| `backend/facturas-service` | `orders`, `customers` | `src/facturas/facturas.repository.ts` | `fact:` |
| `backend/detalle-facturas-service` | `order_details`, `products` | `src/detalle/detalle.repository.ts` | `detfact:` |

Pon el endpoint en el microservicio dueño de la tabla. Cada servicio lee **solo** sus tablas y su prefijo. Si una
respuesta necesita datos del otro, la única vía es la llamada controlada `facturas-service` → `detalle-facturas-service`
(`src/detalle-cliente/detalle-cliente.service.ts`: dirección por `DETALLE_FACTURAS_URL`, límite de tiempo,
degradación si falla, nunca al revés; principio X). La respuesta que junta las dos partes no se cachea. Lee el
`CLAUDE.md` del servicio.

## Pasos

1. **SQL en el repositorio** del servicio, parametrizado (`$1`, `$2`…), solo `SELECT`.
   Prueba la consulta antes contra la base (en la fase host:
   `docker compose exec postgres psql -U postgres -d northwind`).
2. **Clave de Redis** con el prefijo del servicio y todos los parámetros que cambian el resultado:
   `fact:lista:p{pagina}:t{tamano}:q{buscar}`, `fact:cab:{id}`, `detfact:item:{id}`. Agrégala a la tabla de `docs/arquitectura.md`.
3. **Servicio** usando el helper (no repetir la lógica):

```ts
const inicio = performance.now();
const { datos, origen } = await this.cache.obtenerOCargar(
  clave,
  this.ttlSegundos,
  () => this.repositorio.obtenerCabecera(id),   // solo se ejecuta si no está en Redis
);
return { datos, origen, ms: Math.round(performance.now() - inicio) };
```

4. `obtenerOCargar`:
   - `GET clave`; si existe → `{ datos: JSON.parse(valor), origen: 'redis' }`.
   - Si no existe → ejecutar el cargador; si hay resultado, `SET clave valor EX ttl` → `origen: 'postgres'`.
   - Si Redis lanza error → advertencia en log (sin datos de clientes) y cargador → `origen: 'postgres'`.
   - No cachear `null`, listas vacías ni 404.
5. **Controlador**: cabeceras `X-Origen-Dato` y `X-Tiempo-Ms` (`@Res({ passthrough: true })` o un interceptor común).

## Pruebas mínimas

- Primera lectura → `origen: 'postgres'`; segunda → `origen: 'redis'`.
- Con Redis caído (mock que lanza error) → responde desde `postgres` sin error 500.
- Parámetros inválidos (`tamano=0`, `id=abc`) → 400.
- Factura inexistente → 404 y no queda en caché.

Después: `npm run build`, `npm test` y `npm run lint` en la carpeta del servicio. Si cambia la forma del JSON,
actualiza el tipo en `frontend/src/tipos/facturas.ts`. Si es una ruta nueva fuera de `/api/facturas` y
`/api/detalle-facturas`, añádela a `backend/nginx.conf`.
