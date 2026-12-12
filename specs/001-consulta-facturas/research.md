# Investigación (Fase 0): Consulta de facturas de Northwind

Cada decisión resuelve una duda técnica del plan. Formato: Decisión / Razón / Alternativas descartadas.

## 1. Versiones de la plataforma

- **Decisión**: Node.js 24 LTS (instalado en el host: v24.12.0, npm 11.6.2). Backend con NestJS 11
  (Express 5 por defecto). Frontend con Vite y la plantilla `react-ts` (React 19), TanStack Query v5 y
  Tailwind CSS v4 con el plugin `@tailwindcss/vite`. Se usan las versiones que instalan los generadores
  oficiales (`@nestjs/cli new`, `npm create vite@latest`); `package-lock.json` las fija.
- **Razón**: son las versiones LTS y estables actuales. La imagen `node:lts-slim` del Dockerfile coincide
  con la del host.
- **Alternativas descartadas**: Node 20 (funciona, pero no trae `process.loadEnvFile` estable) y Tailwind v3
  con PostCSS (más configuración).

## 2. Carga de variables de entorno sin librerías extra

- **Decisión**: `src/config/configuracion.ts` llama a `process.loadEnvFile('.env')` solo si el archivo existe
  (función nativa de Node). Después valida a mano que existan `PORT`, `DATABASE_URL`, `REDIS_URL`,
  `CORS_ORIGIN`, `CACHE_TTL_SEGUNDOS` y `NOMBRE_ENTORNO`. Si falta alguna, lanza un error en español con el
  nombre de la variable y el servicio no arranca.
- **Razón**: la constitución (IX) prohíbe librerías no pedidas; `@nestjs/config` y `dotenv` no están en el
  stack. En Docker (fase VMs) no hay `.env`: las variables llegan desde el compose.
- **Alternativas descartadas**: `@nestjs/config` (dependencia extra) y `node --env-file` en los scripts de
  npm (no funciona bien con `nest start --watch`).

## 3. Ruta `/salud` frente a `/:id`

- **Decisión**: `SaludModule` se importa en `AppModule` **antes** que `FacturasModule`, para que su ruta se
  registre primero. Además, `:id` usa `ParseIntPipe`. Una prueba e2e comprueba que `GET /api/facturas/salud`
  responde 200 y no 400.
- **Razón**: NestJS registra las rutas en el orden de los módulos. Con Express 5 ya no se admiten
  expresiones regulares en las rutas (`:id(\\d+)`), así que el orden es el mecanismo fiable, y la prueba
  protege contra regresiones.
- **Alternativas descartadas**: poner `salud` dentro de `FacturasController` (contradice la estructura de
  `backend/facturas-service/CLAUDE.md`) y usar una regex en la ruta (no la admite Express 5).

## 4. Cabeceras de demostración

- **Decisión**: el servicio de facturas devuelve `{ datos, origen, ms }`. El controlador usa
  `@Res({ passthrough: true })` para poner `X-Origen-Dato`, `X-Tiempo-Ms` y `Cache-Control: no-store`, y
  devuelve solo `datos`. CORS expone `X-Origen-Dato` y `X-Tiempo-Ms`.
- **Razón**: es la forma indicada en la skill `endpoint-cache-aside` y la más fácil de explicar.
  `no-store` evita que el navegador reutilice respuestas (aclaración 3).
- **Alternativas descartadas**: un interceptor global (más abstracto para dos rutas).

## 5. Tipos de datos de `pg`

- **Decisión**: se registra `types.setTypeParser(1082, v => v)` para que las columnas `date` lleguen como texto
  `YYYY-MM-DD`, sin convertirse a `Date`. Los montos (`real`) y los `ROUND(...)::numeric` (que `pg` entrega como
  texto) se convierten a `number` con 2 decimales en el repositorio, con una función `aDosDecimales`. Las
  claves `smallint` llegan como `number`.
- **Razón**: convertir `date` a `Date` en JavaScript aplica la zona horaria y puede correr el día al
  serializar (Ecuador es UTC−5). Los DTO deben exponer `number` (regla del CLAUDE.md del servicio).
- **Alternativas descartadas**: `to_char` en cada consulta (ensucia el SQL que el docente quiere ver).

## 6. Búsqueda literal y total del listado

- **Decisión**: `buscar` se recorta; si queda vacío pasa a `NULL`. Antes de enviarlo como parámetro se escapan
  `\`, `%` y `_`, y la consulta usa `ILIKE '%' || $1 || '%' ESCAPE '\'`. El total sale de una segunda consulta
  `COUNT(*)` con el mismo `WHERE`, sobre `orders` unida a `customers`. El listado y el total se guardan juntos
  en la misma clave de caché.
- **Razón**: un `%` escrito por el usuario debe buscarse literalmente (caso límite de la especificación), y el
  total debe coincidir con el filtro (FR-002). Todo sigue parametrizado.
- **Alternativas descartadas**: `COUNT(*) OVER()` en la misma consulta (devuelve 0 filas fuera de rango y se
  pierde el total).

## 7. Clave de caché con búsqueda

- **Decisión**: `fact:lista:p{pagina}:t{tamano}:q{buscar}`, donde `buscar` se normaliza en minúsculas y recortado
  (vacío = `q`). Esa clave no se escribe nunca en los logs (principio VIII). Para facturas: `fact:item:{id}`.
- **Razón**: `ILIKE` no distingue mayúsculas, así que "ana" y "ANA" dan el mismo resultado y comparten clave.
- **Alternativas descartadas**: hacer un hash de la búsqueda (oculta la clave en el `MONITOR` de la demo).

## 8. Redis con degradación rápida

- **Decisión**: `ioredis` con `maxRetriesPerRequest: 1`, `enableOfflineQueue: false` y `connectTimeout: 1000`,
  con su `retryStrategy` por defecto, que reconecta sola. Se escucha el evento `error` y se registra una sola
  advertencia por caída (sin datos sensibles). `cache.service.ts` captura cualquier error de `GET` o `SET` y
  sigue con PostgreSQL.
- **Razón**: si Redis está detenido, la llamada falla al instante y no se queda esperando (FR-011, SC-004).
- **Alternativas descartadas**: cola offline (deja las peticiones colgadas hasta que vuelve Redis).

## 9. Salud

- **Decisión**: `GET /api/facturas/salud` mide el tiempo de un `PING` a Redis y de un
  `SELECT count(*) FROM orders` en PostgreSQL, cada uno con un límite de 1,5 s. Responde siempre 200, con
  `ok: false` en el componente que falle. `host` se obtiene de la URL (`host:puerto`), sin usuario ni
  contraseña.
- **Razón**: la franja debe distinguir qué componente cayó. Si `/salud` no responde, el que cayó es la API.
- **Alternativas descartadas**: responder 503 cuando algo falla (el frontend perdería el detalle).

## 10. Frontend sin caché en el navegador

- **Decisión**: TanStack Query con `staleTime: 0`, `gcTime: 0` y `refetchOnWindowFocus: false`. `fetch` usa
  `cache: 'no-store'`. "Recargar" llama a `refetch()`. La salud usa `refetchInterval: 5000`.
- **Razón**: la aclaración 3 exige una petición real en cada apertura y en cada recarga, para que la insignia
  diga la verdad.
- **Alternativas descartadas**: `staleTime` alto (la insignia mostraría un origen viejo).

## 11. Pruebas

- **Decisión**: Jest (incluido con Nest).
  - Pruebas unitarias de `CacheService`: hit, miss, Redis caído, no cachear vacíos.
  - Pruebas unitarias de las conversiones del repositorio.
  - Pruebas e2e con `supertest`, usando `PostgresService` y `RedisService` simulados: 400, 404, cabeceras y
    que `/salud` no choque con `:id`.
  - Las pruebas contra la base real (830 facturas, la 10248 = 440.00) se hacen con el `quickstart.md`
    contra `docker-host`.
  - En el frontend no se agrega librería de pruebas: se verifica con `npm run build` y los escenarios del
    quickstart.
- **Razón**: `npm test` debe pasar sin Docker encendido. La constitución pide pruebas por historia sin
  librerías extra.
- **Alternativas descartadas**: Testcontainers (requiere Docker en las pruebas y es otra dependencia) y
  Vitest/Testing Library en el frontend (no se pidieron).

## 12. Dockerfile en este entregable

- **Decisión**: se deja escrito `backend/facturas-service/Dockerfile` (multi-etapa, `node:lts-slim`) porque no
  afecta la ejecución en el host. **No** se construye ni se prueba en este entregable.
- **Razón**: la fase VMs lo necesitará y no añade riesgo.
- **Alternativas descartadas**: posponerlo (habría que volver a abrir el servicio en la fase VMs).

## 13. Herramientas pendientes en el host

- **Hallazgo**: `docker` **no está instalado** en el host (comprobado el 2026-12-11). Hace falta para el Paso 3
  (docker-host). Según `PLAN.md`, se darán al usuario las instrucciones de instalación en ese paso. No bloquea el
  Paso 2 (frontend con datos de prueba).
