---
description: "Lista de tareas de la funcionalidad 001-consulta-facturas (Entregable 1, host)"
---

# Tareas: Consulta de facturas de Northwind

**Entrada**: documentos de diseño en `specs/001-consulta-facturas/`

**Prerrequisitos**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/api-facturas.md](contracts/api-facturas.md), [quickstart.md](quickstart.md)

**Pruebas**: la constitución (principio IX) pide pruebas por historia. Backend: Jest/supertest con Redis y PostgreSQL
simulados. Frontend: `npm run build` y los escenarios de `quickstart.md`, sin librería de pruebas.

**Organización**: por historia de usuario. Cada tarea indica la ruta, así se puede filtrar por `frontend/` (Paso 2
de `PLAN.md`) o por `backend/` (Paso 5). Ver "Correspondencia con PLAN.md" al final.

## Formato: `[ID] [P?] [Historia] Descripción`

- **[P]**: se puede hacer en paralelo (otro archivo y sin dependencias pendientes)
- **[USn]**: historia de usuario de `spec.md`
- Rutas relativas a la raíz del repositorio

---

## Fase 1: Preparación (proyectos base)

**Propósito**: crear los proyectos de frontend y backend sin borrar los `CLAUDE.md` existentes.

- [X] T001 Crear el proyecto Vite `react-ts` en una carpeta temporal (`npm create vite@latest frontend-tmp -- --template react-ts`) y mover su contenido a `frontend/` sin sobrescribir `frontend/CLAUDE.md`. Quitar el ejemplo de Vite (`src/App.css`, `src/assets/`, el contador de `src/App.tsx`).
- [X] T002 Instalar en `frontend/` `@tanstack/react-query`, `tailwindcss` y `@tailwindcss/vite`. Configurar el plugin en `frontend/vite.config.ts` y dejar `frontend/src/index.css` solo con `@import "tailwindcss";`. Confirmar `"strict": true` en `frontend/tsconfig.app.json`.
- [X] T003 Crear `frontend/.env.local` con `VITE_USAR_DATOS_PRUEBA=true` y `VITE_API_URL=http://localhost:3001/api`. Declarar ambas variables en `frontend/src/vite-env.d.ts` (`ImportMetaEnv`). Comprobar que `.env.local` está en `.gitignore`.
- [X] T004 [P] Generar el proyecto con `npx @nestjs/cli new facturas-service --skip-git --package-manager npm` en una carpeta temporal y mover su contenido a `backend/facturas-service/` sin sobrescribir `CLAUDE.md` ni `.env.example`. Borrar `app.controller.ts`, `app.service.ts` y `app.controller.spec.ts` de ejemplo.
- [X] T005 Instalar en `backend/facturas-service/` `pg`, `ioredis`, `class-validator`, `class-transformer` y, como dependencia de desarrollo, `@types/pg`. Activar `"strict": true` en `backend/facturas-service/tsconfig.json`. Comprobar que `npm run build` compila.

---

## Fase 2: Base común (bloquea a todas las historias)

**Propósito**: tipos, cliente HTTP, configuración, conexiones y caché que usan todas las historias.

### Frontend

- [X] T006 [P] Crear `frontend/src/tipos/facturas.ts` con `FacturaResumen`, `ListaFacturas`, `CabeceraFactura`, `LineaFactura`, `FacturaDetalle`, `RespuestaSalud`, `Origen = 'redis' | 'postgres' | 'prueba'` y `ConOrigen<T> = { datos: T; origen: Origen; ms: number }`. Campos exactamente como en `data-model.md`; `fechaEnvio: string | null`; `descuento` es una "fracción de 0 a 1".
- [X] T007 [P] Crear `frontend/src/utilidades/formato.ts` con estas funciones:
  - `formatearMonto(n)`: 2 decimales y separador de miles, con `Intl.NumberFormat('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })`.
  - `formatearFecha('YYYY-MM-DD')`: devuelve `dd/mm/aaaa` partiendo el texto, sin crear un `Date`.
  - `formatearDescuento(0.15)`: devuelve `15 %`.
- [X] T008 Crear `frontend/src/api/cliente.ts` con `pedir<T>(ruta): Promise<ConOrigen<T>>`:
  - Usa `fetch(import.meta.env.VITE_API_URL + ruta, { cache: 'no-store' })`.
  - Lee `X-Origen-Dato` y `X-Tiempo-Ms`.
  - Convierte los errores a español: 400 usa el `message` del servicio, 404 da "Factura no encontrada" y un fallo de red da "No se pudo conectar con el servicio".
  - Sin `console.log` de datos.
- [X] T009 [P] Crear `frontend/src/api/datosDePrueba.ts` con 5 facturas reales de Northwind (las comprueba T046 contra la base):
  - 10248 VINET "Vins et alcools Chevalier", France, 1996-07-04, flete 32.38. Líneas: 11 Queso Cabrales 14×12; 42 Singaporean Hokkien Fried Mee 9.8×10; 72 Mozzarella di Giovanni 34.8×5. Total 440.00.
  - 10249 TOMSP "Toms Spezialitäten", Germany, 1996-07-05, flete 11.61. Líneas: 14 Tofu 18.6×9; 51 Manjimup Dried Apples 42.4×40. Total 1863.40.
  - 10250 HANAR "Hanari Carnes", Brazil, 1996-07-08, flete 65.83. Líneas: 41 Jack's New England Clam Chowder 7.7×10; 51 Manjimup Dried Apples 42.4×35 con descuento 0.15; 65 Louisiana Fiery Hot Pepper Sauce 16.8×15 con descuento 0.15. Total 1552.60.
  - 10251 VICTE "Victuailles en stock", France, 1996-07-08, flete 41.34. Líneas: 22 Gustaf's Knäckebröd 16.8×6 con descuento 0.05; 57 Ravioli Angelo 15.6×15 con descuento 0.05; 65 Louisiana Fiery Hot Pepper Sauce 16.8×20. Total 654.06.
  - 10252 SUPRD "Suprêmes délices", Belgium, 1996-07-09, flete 51.30. Líneas: 20 Sir Rodney's Marmalade 64.8×40 con descuento 0.05; 33 Geitost 2×25 con descuento 0.05; 60 Camembert Pierrot 27.2×40. Total 3597.90.
- [X] T010 Crear `frontend/src/api/facturas.ts` con `listarFacturas(pagina, tamano, buscar)`, `obtenerFactura(id)` y `salud()`, que usan `pedir`.
  - Si `VITE_USAR_DATOS_PRUEBA === 'true'`, responden desde `datosDePrueba.ts`: mismo orden, filtro y paginación que el servicio, `origen: 'prueba'`, `ms: 0`, y un error "Factura no encontrada" para un id inexistente.
  - En ese modo, `salud()` devuelve `entorno: 'prueba'`.
- [X] T011 Configurar `frontend/src/main.tsx` con un `QueryClientProvider` (`staleTime: 0`, `gcTime: 0`, `refetchOnWindowFocus: false`, `retry: false`). Crear `frontend/src/App.tsx` con el esqueleto de una sola página: franja arriba, tabla a la izquierda y panel lateral a la derecha (el panel solo aparece con una factura elegida).
- [X] T012 [P] Crear `frontend/src/componentes/InsigniaOrigen.tsx`, que recibe `origen` y `ms`:
  - "Redis" en naranja, "PostgreSQL" en azul y "Datos de prueba" en gris, cada uno seguido de "· N ms".
  - No usar rojo: en la franja de estado, el rojo significa "caído".

### Entorno de datos en el host (Pasos 3–4 de PLAN.md)

- [X] T013 Comprobar `docker version`, `docker compose version` y `docker run --rm hello-world`. Si falta Docker, dar al usuario las instrucciones del Paso 3 de `PLAN.md` y esperar. No instalarlo.
- [X] T014 Descargar `northwind.sql` a `docker-host/init/01-northwind.sql`. El usuario crea `docker-host/.env` desde `.env.example`. Ejecutar `docker compose up -d` en `docker-host/` y verificar:
  - Con `nw_lector`: `orders` = 830 y `order_details` = 2155.
  - Un `INSERT` con `nw_lector` da "permission denied".
  - `redis-cli ping` responde `PONG`.
  - `\d orders` y `\d order_details` coinciden con `data-model.md`.

### Backend

- [X] T015 Crear `backend/facturas-service/src/config/configuracion.ts`:
  - Si existe `.env`, llama a `process.loadEnvFile('.env')`.
  - Valida `PORT`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`, `CACHE_TTL_SEGUNDOS` (entero > 0) y `NOMBRE_ENTORNO`. Si falta una, lanza `Error("Falta la variable de entorno X")`.
  - Exporta un objeto tipado y `hostDeUrl(url)`, que devuelve `host:puerto` sin credenciales.
- [X] T016 [P] Crear `backend/facturas-service/src/postgres/postgres.service.ts` y `postgres.module.ts` (global):
  - `Pool` con `max: 10` y `connectionTimeoutMillis: 3000`.
  - `types.setTypeParser(1082, v => v)` para que `date` llegue como texto.
  - `consultar<T>(sql, params)` y cierre en `onModuleDestroy`.
- [X] T017 [P] Crear `backend/facturas-service/src/redis/redis.service.ts` y `redis.module.ts` (global):
  - `ioredis` con `maxRetriesPerRequest: 1`, `enableOfflineQueue: false` y `connectTimeout: 1000`.
  - Escucha el evento `error` y registra una sola advertencia por caída, sin URL ni contraseña.
  - Expone `get`, `set(clave, valor, ttl)` (con `EX`) y `ping`. Prohibidos `FLUSHALL`, `KEYS` y `CONFIG`.
- [X] T018 Crear `backend/facturas-service/src/cache/cache.service.ts` y `cache.module.ts` con `obtenerOCargar<T>(clave, ttl, cargador, esVacio?)`:
  - Hit: `{ datos: JSON.parse, origen: 'redis' }`.
  - Miss: ejecuta el cargador y guarda con TTL solo si el resultado no es vacío; devuelve `origen: 'postgres'`.
  - Error de Redis en `get` o `set`: registra una advertencia **sin la clave** y sigue con el cargador.
- [X] T019 [P] Crear la prueba `backend/facturas-service/test/cache.service.spec.ts` con `RedisService` simulado. Casos:
  - Hit devuelve `redis`.
  - Miss devuelve `postgres` y llama a `set` con el TTL.
  - Si `get` lanza un error, devuelve `postgres` sin error.
  - Si `set` lanza un error, devuelve `postgres`.
  - Un resultado vacío no llama a `set`.
- [X] T020 Configurar `backend/facturas-service/src/main.ts`:
  - `setGlobalPrefix('api/facturas')`.
  - `enableCors({ origin: CORS_ORIGIN, exposedHeaders: ['X-Origen-Dato','X-Tiempo-Ms'] })`.
  - `ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })`.
  - `listen(PORT)`.

  Configurar `backend/facturas-service/src/app.module.ts` importando, en este orden: Config, Postgres, Redis, Cache, **SaludModule antes que FacturasModule**. Añadir en Jest `moduleNameMapper` y `testRegex` para que `npm test` ejecute `test/*.spec.ts` y `test/*.e2e-spec.ts`.

**Punto de control**: la base está lista, el backend compila y `npm test` pasa `cache.service.spec.ts`.

---

## Fase 3: Historia 1 — Ver el listado de facturas (P1) 🎯 MVP

**Objetivo**: tabla paginada de 20 en 20 con total, orden `fecha DESC, orderId DESC`, flete y total.

**Prueba independiente**: se ven 20 facturas con total 830 y la página 2 muestra las 21–40 (quickstart C1 y D).

### Pruebas de la Historia 1

- [X] T021 [P] [US1] Crear `backend/facturas-service/test/facturas.e2e-spec.ts`, con `PostgresService` y `RedisService` simulados. Casos:
  - `GET /api/facturas` → 200 con `{ datos, total, pagina: 1, tamano: 20 }`, `X-Origen-Dato`, `X-Tiempo-Ms` y `Cache-Control: no-store`.
  - `pagina=0`, `tamano=0` y `tamano=101` → 400.
  - Una página fuera de rango → 200 con `datos: []` y el total real, sin llamar a `set`.
- [X] T022 [P] [US1] Crear `backend/facturas-service/test/facturas.repository.spec.ts`. Casos:
  - `aDosDecimales` convierte `"440.00"` a `440` y `32.38` (real) a `32.38`.
  - El mapeo de una fila SQL produce un `FacturaResumen` con los nombres de `data-model.md`.

### Implementación de la Historia 1

- [X] T023 [P] [US1] Crear `backend/facturas-service/src/facturas/dto/listar-facturas-query.dto.ts` con `class-validator` y `class-transformer`:
  - "`pagina` entero ≥ 1, por defecto 1".
  - "`tamano` entero 1–100, por defecto 20".
  - "`buscar` texto ≤ 100 caracteres; se recorta; vacío = sin filtro".
  - Mensajes en español.

  Crear también `factura-resumen.dto.ts` (`FacturaResumenDto`, `ListaFacturasDto`).
- [X] T024 [US1] Crear `backend/facturas-service/src/facturas/facturas.repository.ts`:
  - `listarFacturas(buscar | null, limite, desplazamiento)` con el SQL de referencia de `backend/facturas-service/CLAUDE.md`. Agrega `ILIKE ... ESCAPE '\'` y devuelve `clienteId`.
  - `contarFacturas(buscar | null)` con `SELECT count(*)` de `orders` unida a `customers` y el mismo `WHERE`.
  - `aDosDecimales` exportada.
  - Solo `SELECT` parametrizados.
- [X] T025 [US1] Crear `backend/facturas-service/src/facturas/facturas.service.ts` con `listar(query)`:
  - Normaliza `buscar` (recorte y minúsculas para la clave; `null` si queda vacío).
  - Clave `fact:lista:p{pagina}:t{tamano}:q{buscar}`.
  - `obtenerOCargar` con el cargador `{ datos, total, pagina, tamano }`, considerado vacío si `datos.length === 0`.
  - Mide los `ms` con `performance.now()` y devuelve `{ datos, origen, ms }`.
- [X] T026 [US1] Crear `backend/facturas-service/src/facturas/facturas.controller.ts` con `@Controller()` y `@Get()`:
  - Con `@Res({ passthrough: true })` pone `X-Origen-Dato`, `X-Tiempo-Ms` y `Cache-Control: no-store`, y devuelve `datos`.
  - Crear también `facturas.module.ts`.
- [X] T027 [US1] Crear `frontend/src/componentes/TablaFacturas.tsx`:
  - Columnas N.º, Fecha (`formatearFecha`), Cliente, País, Flete y Total (`formatearMonto`, alineado a la derecha).
  - Paginación Anterior/Siguiente con "Página X de Y · N facturas"; Siguiente se desactiva en la última página.
  - Botón "Recargar" (`refetch`) e `InsigniaOrigen` sobre la tabla.
  - Estados "Cargando…", error en español y "No hay facturas que coincidan".
  - Clic en una fila → `onElegir(orderId)`, y la fila elegida queda resaltada.
- [X] T028 [US1] Conectar `TablaFacturas` en `frontend/src/App.tsx` con `useQuery(['facturas', pagina, tamano, buscar], ...)` y el estado `pagina` y `facturaElegida`.

**Punto de control**: el listado funciona solo, con datos de prueba (Paso 2) o contra el servicio (Paso 5).

---

## Fase 4: Historia 2 — Ver el detalle de una factura (P1)

**Objetivo**: panel lateral con la cabecera, las líneas (descuento en %), el total de líneas y el flete aparte.

**Prueba independiente**: la factura 10248 muestra 3 líneas y 440.00; la 99999 dice "Factura no encontrada" (quickstart C3 y C4).

### Pruebas de la Historia 2

- [X] T029 [P] [US2] Ampliar `backend/facturas-service/test/facturas.e2e-spec.ts`:
  - `GET /api/facturas/10248` (simulado) → 200 con 3 `lineas` y `totalLineas: 440`.
  - `/99999` → 404 "Factura no encontrada", sin llamar a `set`.
  - `/abc` y `/0` → 400.

### Implementación de la Historia 2

- [X] T030 [P] [US2] Crear `backend/facturas-service/src/facturas/dto/factura-detalle.dto.ts` con `CabeceraFacturaDto` ("`fechaEnvio` string | null"), `LineaFacturaDto` ("`descuento` fracción de 0 a 1") y `FacturaDetalleDto`, según `data-model.md`.
- [X] T031 [US2] Añadir a `backend/facturas-service/src/facturas/facturas.repository.ts`:
  - `obtenerCabecera(id)`: un `SELECT` de `orders` unida a `customers`, `WHERE o.order_id = $1`.
  - `obtenerLineas(id)`: el SQL de detalle de referencia.
  - El mapeo de ambos a DTO con `aDosDecimales`.
- [X] T032 [US2] Añadir `obtener(id)` en `backend/facturas-service/src/facturas/facturas.service.ts`:
  - Clave `fact:item:{id}` y un cargador que devuelve `null` si no hay cabecera, considerado vacío para no cachearlo.
  - Si `datos` es `null`, lanza `NotFoundException('Factura no encontrada')`.
  - `totalLineas` es la suma de los `subtotal` con 2 decimales.
- [X] T033 [US2] Añadir `@Get(':id')` en `backend/facturas-service/src/facturas/facturas.controller.ts`, con `ParseIntPipe` (mensaje en español) y la comprobación de "entero positivo" (400 si es ≤ 0). Pone las mismas cabeceras que el listado.
- [X] T034 [US2] Crear `frontend/src/componentes/DetalleFactura.tsx` (panel lateral):
  - Cabecera (N.º, fechas, cliente, enviar a, ciudad, país).
  - Tabla de líneas: producto, precio unitario, cantidad, descuento (`formatearDescuento`) y subtotal.
  - Total de líneas y flete por separado.
  - `InsigniaOrigen` propia, botón "Recargar" propio y botón "Cerrar".
  - El 404 se muestra como "Factura no encontrada".
  - Usa `useQuery(['factura', id], ...)` y se monta en `frontend/src/App.tsx`.

**Punto de control**: el listado y el detalle funcionan de forma independiente.

---

## Fase 5: Historia 3 — Buscar facturas (P2)

**Objetivo**: búsqueda por parte del nombre del cliente (sin distinguir mayúsculas) o por número exacto, al pulsar Enter o "Buscar".

**Prueba independiente**: "10248" devuelve 1 resultado, `%` se busca literalmente y al vaciar el buscador vuelve el listado completo (quickstart C6 y C7).

### Pruebas de la Historia 3

- [X] T035 [P] [US3] Ampliar `backend/facturas-service/test/facturas.repository.spec.ts`:
  - `escaparPatronLike('50%_a\\b')` escapa `\`, `%` y `_`.
  - Ampliar también `facturas.e2e-spec.ts`: `buscar` de 101 caracteres → 400, y `buscar=' ANA '` usa la clave `fact:lista:p1:t20:qana`.

### Implementación de la Historia 3

- [X] T036 [US3] Añadir `escaparPatronLike` en `backend/facturas-service/src/facturas/facturas.repository.ts` y aplicarla al parámetro de `ILIKE` en `listarFacturas` y `contarFacturas`. La coincidencia exacta con `o.order_id::text = $1` usa el texto recortado sin escapar.
- [X] T037 [US3] Añadir el buscador en `frontend/src/componentes/TablaFacturas.tsx`:
  - Un campo de texto y un botón "Buscar"; la búsqueda se ejecuta solo al enviar el formulario (Enter o el botón), nunca al teclear.
  - Al buscar vuelve a la página 1.
  - Botón "Limpiar" que vacía el texto y vuelve al listado completo.
  - En modo de datos de prueba, el filtrado equivalente está en `frontend/src/api/facturas.ts`.

**Punto de control**: la búsqueda funciona sin afectar al listado ni al detalle.

---

## Fase 6: Historia 4 — Origen del dato y tiempo (P2)

**Objetivo**: insignia Redis/PostgreSQL con ms en la tabla y en el detalle; la recarga muestra el paso de PostgreSQL a Redis; con Redis caído todo sigue funcionando.

**Prueba independiente**: quickstart C1, C2 y C9, y en el navegador "Recargar" → Redis.

### Pruebas de la Historia 4

- [X] T038 [P] [US4] Ampliar `backend/facturas-service/test/facturas.e2e-spec.ts` con un Redis simulado en memoria:
  - La primera llamada a `/api/facturas` da `X-Origen-Dato: postgres` y la segunda `redis`.
  - Con un Redis simulado que lanza errores, `/api/facturas` y `/api/facturas/10248` responden 200 con `postgres`.

### Implementación de la Historia 4

- [X] T039 [US4] Revisar `backend/facturas-service/src/redis/redis.service.ts` y `cache.service.ts` con Redis detenido de verdad (`docker compose stop redis`):
  - La respuesta llega en menos de 1,5 s.
  - Se registra una sola advertencia por caída, sin claves ni datos.
  - Se reconecta sola al hacer `docker compose start redis`.
- [X] T040 [US4] En `frontend/src/componentes/TablaFacturas.tsx` y `DetalleFactura.tsx`, mostrar `InsigniaOrigen` con el `origen` y los `ms` de **la última petición**: durante un `refetch`, la insignia no cambia hasta que llega la respuesta. Comprobar en la pestaña Red del navegador que cada apertura y recarga hace una petición real.

**Punto de control**: la demostración PostgreSQL → Redis se ve en la tabla y en el detalle.

---

## Fase 7: Historia 5 — Franja de estado (P3)

**Objetivo**: franja con API, Redis y PostgreSQL en verde o rojo, con sus ms y el entorno, actualizada cada 5 s.

**Prueba independiente**: con Redis detenido, la caché pasa a rojo en menos de 10 s y la tabla sigue cargando (quickstart C8, C9 y D).

### Pruebas de la Historia 5

- [X] T041 [P] [US5] Ampliar `backend/facturas-service/test/facturas.e2e-spec.ts`:
  - `GET /api/facturas/salud` → 200 (no 400) con `servicio`, `entorno`, `redis{ok,ms,host}` y `postgres{ok,ms,host,facturas}`.
  - Con Redis simulado caído → `redis.ok: false`, `ms: null`.
  - `host` no contiene `@` ni la contraseña.

### Implementación de la Historia 5

- [X] T042 [US5] Crear `backend/facturas-service/src/salud/salud.controller.ts` y `salud.module.ts`, con `@Get('salud')`:
  - `PING` a Redis y `SELECT count(*) FROM orders` en paralelo, cada uno con un límite de 1,5 s.
  - Responde siempre 200 con `Cache-Control: no-store`.
  - `host` sale de `hostDeUrl`.
  - Va importado antes que `FacturasModule` en `app.module.ts`.
- [X] T043 [US5] Crear `frontend/src/componentes/EstadoMaquinas.tsx`:
  - Usa `useQuery(['salud'], salud, { refetchInterval: 5000 })`.
  - Muestra Host (siempre verde), API (verde si `/salud` responde), Redis y PostgreSQL, con sus ms y la etiqueta del entorno.
  - Si `/salud` falla, marca la API, Redis y PostgreSQL en rojo con "sin respuesta".
  - En modo de datos de prueba muestra "Datos de prueba (sin servicio)".
  - No consulta `/api/gateway/salud` cuando el entorno es `host`.
  - Se monta en `frontend/src/App.tsx`.

**Punto de control**: las 5 historias funcionan.

---

## Fase 8: Pulido e integración (Paso 6 de PLAN.md)

- [X] T044 [P] Crear `backend/facturas-service/Dockerfile` multi-etapa sobre `node:lts-slim`: `npm ci` y `npm run build`, y una imagen final con `dist/` y las dependencias de producción, con `CMD ["node", "dist/main.js"]`. Crear también `.dockerignore` (`node_modules`, `dist`, `.env`). No construirlo en este entregable.
- [X] T045 [P] Revisar con LOPDP:
  - `grep` de `console.log`, `logger.log` y `logger.warn` en `backend/facturas-service/src` y `frontend/src`.
  - Ningún log contiene nombres de clientes, direcciones, claves `fact:lista` ni `buscar`.
- [X] T046 Ejecutar el quickstart C (C1 a C9) contra `docker-host` con `npm run start:dev`, y guardar la evidencia. Comparar `frontend/src/api/datosDePrueba.ts` con la base (`/api/facturas/10248` … `10252`) y corregir si hay diferencias.
- [X] T047 El usuario cambia `frontend/.env.local` a `VITE_USAR_DATOS_PRUEBA=false`. Ejecutar el quickstart D: franja en verde con "host", 830 facturas, PostgreSQL → Redis al recargar, búsqueda, detalle de la 10248 y Redis detenido → rojo.
  - SC-001: con la caché vacía (esperar más de 60 s o reiniciar Redis), medir en la pestaña Red del navegador que la primera carga del listado tarda menos de 2 s, y anotar el valor como evidencia.
- [X] T048 [P] Actualizar `docs/arquitectura.md` (clave de lista con `buscar` normalizado en minúsculas) y `README.md` (cómo ejecutar el Entregable 1 en el host).
- [X] T049 Puertas finales: `npm run build` en `frontend/`, y `npm run build` y `npm test` en `backend/facturas-service/`, sin errores. `git status` sin `.env`, `.env.local`, `node_modules/` ni `01-northwind.sql`.

---

## Fase 9: Enmienda — separación en dos microservicios (constitución 2.0.0)

**Propósito**: dejar en `facturas-service` solo `orders` (listado y cabecera) y pasar las líneas a
`detalle-facturas-service` (tareas en [`specs/002-detalle-facturas/tasks.md`](../002-detalle-facturas/tasks.md)).
Reemplaza en parte a T029–T032: `obtenerLineas`, `FacturaDetalleDto` y la clave `fact:item:{id}` salen de este servicio.

- [X] T050 [US2] En `backend/facturas-service/src/facturas/`: sustituir `factura-detalle.dto.ts` por `dto/factura-cabecera.dto.ts` (`CabeceraFacturaDto`), quitar `obtenerLineas` y `SQL_LINEAS` del repositorio y dejar `SQL_CABECERA`.
- [X] T051 [US2] En `facturas.service.ts`, `obtener(id)` devuelve solo la cabecera con la clave `fact:cab:{id}`; 404 "Factura no encontrada" si no existe, sin cachearlo.
- [X] T052 [P] [US2] Actualizar `backend/facturas-service/test/facturas.e2e-spec.ts`: `/10248` devuelve la cabecera sin `lineas`; `/99999` → 404 sin `set`; con Redis caído, listado y cabecera responden 200 desde `postgres`.
- [X] T053 Migrar las pruebas de Jest a Vitest (`vitest.config.ts`, `vitest.config.e2e.ts`) y añadir `test/configuracion.spec.ts` (variable que falta, TTL inválido, `hostDeUrl` sin credenciales).
- [X] T054 [US2] Frontend: `src/api/cliente.ts` con una URL base por servicio (`VITE_API_FACTURAS_URL`, `VITE_API_DETALLE_URL`); `src/api/facturas.ts` con `obtenerCabecera`; `DetalleFactura.tsx` pide cabecera y líneas a la vez, con una insignia y un error independientes para cada una.
- [X] T055 [US5] `EstadoMaquinas.tsx` consulta las dos rutas de salud cada 5 s y muestra cada servicio por separado.
- [X] T056 Fase VMs: `backend/nginx.conf` y `backend/docker-compose.yml` con las rutas `/api/facturas` y `/api/detalle-facturas`; modo sin Docker en `backend/sin-docker/`.
- [X] T057 Puertas: `npm run build` y `npm test` en los dos servicios, y `npm run build` en `frontend/`.

---

## Dependencias y orden de ejecución

### Entre fases

- **Fase 1** → **Fase 2**: T001–T003 antes de T006–T012 (frontend); T004–T005 antes de T015–T020 (backend).
- **T013–T014** (Docker y Northwind) solo bloquean la ejecución real del servicio (T039, T046, T047), no su programación ni `npm test`.
- **Historias (Fases 3–7)**: dependen de la Fase 2. US1 y US2 son independientes entre sí; US3 amplía US1 (mismo componente y repositorio); US4 usa la caché de la Fase 2 sobre US1 y US2; US5 es independiente.
- **Fase 8**: después de las historias.

### Dentro de cada historia

Pruebas → DTO → repositorio → servicio → controlador → componente del frontend.

### Archivos compartidos (sin [P] entre sí)

`facturas.repository.ts` (T024, T031, T036), `facturas.service.ts` (T025, T032), `facturas.controller.ts` (T026, T033),
`facturas.e2e-spec.ts` (T021, T029, T035, T038, T041), `TablaFacturas.tsx` (T027, T037, T040) y `App.tsx` (T011, T028, T034, T043).

## Ejemplo en paralelo: Historia 1

```text
T021 [US1] pruebas e2e del listado          (test/facturas.e2e-spec.ts)
T022 [US1] pruebas del repositorio          (test/facturas.repository.spec.ts)
T023 [US1] DTO de consulta y de resumen     (src/facturas/dto/)
```

En la Fase 2 también pueden ir en paralelo T006, T007, T009 y T012 (frontend), y T016, T017 y T019 (backend).

## Correspondencia con PLAN.md (orden real de trabajo)

| Paso de PLAN.md | Tareas | Evidencia |
|---|---|---|
| Paso 2: frontend con datos de prueba | T001–T003, T006–T012, T027–T028, T034, T037, T040 (solo frontend), T043 | `npm run dev`, la 10248 da 3 líneas y 440.00, `npm run build` |
| Paso 3: Docker | T013 | `hello-world` |
| Paso 4: docker-host | T014 | 830 / 2155 / permission denied / PONG |
| Paso 5: servicio en el host | T004–T005, T015–T026, T029–T033, T035–T036, T038–T039, T041–T042, T044–T046 | `npm run build`, `npm test` y quickstart C |
| Paso 6: frontend + servicio | T047–T049 | quickstart D |

## Estrategia de implementación

1. **MVP**: Fase 1, la Fase 2 del frontend, US1 y US2 con datos de prueba. Así ya se puede enseñar la tabla y el detalle (Paso 2).
2. Backend: Fase 2 del backend, luego US1 → US2 → US3 → US4 → US5 del lado del servidor, con `npm test` en verde después de cada historia (Paso 5).
3. Integración (Paso 6) y pulido.
4. Al terminar cada paso de PLAN.md: evidencia, `git commit` y esperar la confirmación del usuario.

## Notas

- [P] = otro archivo y sin dependencias pendientes. [USn] = trazabilidad con `spec.md`.
- No se toca `redis/`, `postgres/`, `backend/nginx.conf` ni `backend/docker-compose.yml` (fase VMs).
- Las contraseñas las pone el usuario en los `.env`; nunca se piden por chat.
