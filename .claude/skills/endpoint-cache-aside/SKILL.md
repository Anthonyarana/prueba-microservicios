---
name: endpoint-cache-aside
description: Crea o modifica un endpoint de lectura en facturas-service (NestJS) aplicando el patrón cache-aside con Redis y PostgreSQL (Northwind), con SQL parametrizado y las cabeceras de demostración X-Origen-Dato y X-Tiempo-Ms. Usar al agregar o cambiar endpoints GET.
---

# Endpoint con cache-aside (solo lectura)

Sigue la estructura de `backend/facturas-service/CLAUDE.md`: controlador → servicio → repositorio, DTO en `dto/`.

## Pasos

1. **SQL en el repositorio** (`facturas.repository.ts`), parametrizado (`$1`, `$2`…), solo `SELECT`.
   Prueba la consulta antes contra la base (en la fase host:
   `docker compose exec postgres psql -U postgres -d northwind`).
2. **Clave de Redis** con prefijo `fact:` y todos los parámetros que cambian el resultado:
   `fact:lista:p{pagina}:t{tamano}:q{buscar}`, `fact:item:{id}`. Agrégala a la tabla de `docs/arquitectura.md`.
3. **Servicio** usando el helper (no repetir la lógica):

```ts
const inicio = performance.now();
const { datos, origen } = await this.cache.obtenerOCargar(
  clave,
  this.ttlSegundos,
  () => this.repositorio.obtenerFactura(id),   // solo se ejecuta si no está en Redis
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
