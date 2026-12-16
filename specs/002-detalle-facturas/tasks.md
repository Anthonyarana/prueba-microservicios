---
description: "Lista de tareas de la funcionalidad 002-detalle-facturas (microservicio 2: detalle-facturas-service)"
---

# Tareas: Detalle de facturas de Northwind (microservicio 2)

**Entrada**: documentos de diseño en `specs/002-detalle-facturas/`

**Prerrequisitos**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/api-detalle-facturas.md](contracts/api-detalle-facturas.md), [quickstart.md](quickstart.md)

**Pruebas**: la constitución (principio IX) pide pruebas por historia: Vitest + `supertest` con Redis y PostgreSQL
simulados. Frontend: `npm run build` y los escenarios de `quickstart.md`.

**Estado**: todas las tareas están hechas (`[X]`); esta lista se escribió a partir del código para dejar la
trazabilidad de Spec Kit.

## Formato: `[ID] [P?] [Historia] Descripción`

- **[P]**: se puede hacer en paralelo (otro archivo y sin dependencias pendientes)
- **[USn]**: historia de usuario de `spec.md`
- Rutas relativas a la raíz del repositorio

---

## Fase 1: Preparación

**Propósito**: crear el proyecto sin dependencias nuevas.

- [X] T001 Crear `backend/detalle-facturas-service/` a partir de `backend/facturas-service/` (mismo `package.json` con otro `name` y `description`, `tsconfig*.json`, `nest-cli.json`, `vitest.config*.ts`, `.oxlintrc.json`, `.prettierrc`), sin copiar `node_modules`, `dist` ni `.env`.
- [X] T002 [P] Crear `backend/detalle-facturas-service/.env.example` con `PORT=3002` y las mismas variables que el otro servicio (contraseñas como `CAMBIAR_…`). Comprobar que `.env` está en `.gitignore`.
- [X] T003 [P] Crear `backend/detalle-facturas-service/CLAUDE.md` con la tabla de entornos, la estructura, los endpoints, las reglas (solo `order_details` y `products`, prefijo `detfact:`, sin llamar a `facturas-service`) y los comandos.

---

## Fase 2: Base común (bloquea a todas las historias)

- [X] T004 Copiar `src/config/` (`configuracion.ts`, `config.module.ts`): `loadEnvFile` si hay `.env`, validación de `PORT`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`, `CACHE_TTL_SEGUNDOS` y `NOMBRE_ENTORNO`, y `hostDeUrl` sin credenciales.
- [X] T005 [P] Copiar `src/postgres/` (Pool, `consultar`, parser de `date`, `host`) y `src/redis/` (ioredis con `maxRetriesPerRequest: 1`, `enableOfflineQueue: false`, una advertencia por caída, `get`/`set` con `EX`/`ping`).
- [X] T006 Copiar `src/cache/cache.service.ts` (`obtenerOCargar`) y `cache.module.ts`; actualizar los comentarios al prefijo `detfact:`.
- [X] T007 [P] Crear `backend/detalle-facturas-service/test/cache.service.spec.ts` (hit, miss con TTL, `get` falla, `set` falla, vacío no se guarda) y `test/configuracion.spec.ts` (variable que falta, TTL inválido, `hostDeUrl`).
- [X] T008 Configurar `src/main.ts` con `setGlobalPrefix('api/detalle-facturas')`, CORS con `exposedHeaders: ['X-Origen-Dato','X-Tiempo-Ms']`, `ValidationPipe({ transform, whitelist, forbidNonWhitelisted })` y `enableShutdownHooks()`. En `src/app.module.ts`, importar Config, Postgres, Redis, Cache, **SaludModule antes que DetalleModule**.

**Punto de control**: `npm run build` compila y `npm test` pasa `cache.service` y `configuracion`.

---

## Fase 3: Historia 1 — Ver las líneas de una factura (P1) 🎯 MVP

**Objetivo**: `GET /api/detalle-facturas/:id` con líneas ordenadas por producto y `totalLineas`.

**Prueba independiente**: 10248 → 3 líneas y 440; 99999 → 404; `abc` → 400 (quickstart B1, B3, B4, B5).

### Pruebas de la Historia 1

- [X] T009 [P] [US1] Crear `backend/detalle-facturas-service/test/detalle.repository.spec.ts`: `aDosDecimales` convierte `numeric` (texto) y `real` a 2 decimales, y `mapearLinea` produce `LineaFactura` con los nombres en español.
- [X] T010 [P] [US1] Crear `backend/detalle-facturas-service/test/detalle.e2e-spec.ts` con `PostgresService` y `RedisService` simulados: `10248` → 200 con 3 líneas, `totalLineas` 440 y las cabeceras de demostración; `99999` → 404 sin llamar a `set`.

### Implementación de la Historia 1

- [X] T011 [P] [US1] Crear `src/detalle/dto/detalle-factura.dto.ts` con `LineaFacturaDto` y `DetalleFacturaDto` según `data-model.md`.
- [X] T012 [US1] Crear `src/detalle/detalle.repository.ts` con `aDosDecimales`, `mapearLinea`, `SQL_LINEAS` (`order_details` + `products`, `WHERE od.order_id = $1::int ORDER BY od.product_id`, subtotal con `ROUND(...::numeric, 2)`) y `obtenerLineas(id)`.
- [X] T013 [US1] Crear `src/detalle/detalle.service.ts` con `obtener(id)`: clave `detfact:item:{id}`; el cargador devuelve `null` si no hay líneas; `totalLineas` = suma de subtotales con `aDosDecimales`; `NotFoundException('Detalle de factura no encontrado')`; mide los ms.
- [X] T014 [US1] Crear `src/detalle/detalle.controller.ts` con `@Get(':id')`: `ParseIntPipe` con mensaje propio, rechazo de `id <= 0` o `> 2147483647`, y `X-Origen-Dato`, `X-Tiempo-Ms` y `Cache-Control: no-store`. Crear `detalle.module.ts`.

**Punto de control**: el detalle responde solo, sin el frontend ni el otro servicio.

---

## Fase 4: Historia 2 — Juntar cabecera y líneas sin llamadas entre servicios (P1)

**Objetivo**: el panel pide cabecera y líneas a la vez, con insignia y error independientes.

**Prueba independiente**: quickstart C (dos peticiones simultáneas; apagar un servicio deja ver la parte del otro).

- [X] T015 [US2] En `frontend/src/api/cliente.ts`, `pedir<T>(servicio: 'facturas' | 'detalle', ruta)` con una URL base por servicio (`VITE_API_FACTURAS_URL`, `VITE_API_DETALLE_URL`); si falta una variable, el error dice cuál. Declarar las dos en `frontend/src/vite-env.d.ts` y en `frontend/.env.example`.
- [X] T016 [P] [US2] Añadir `LineaFactura`, `LineasDeFactura` y `SaludDetalle` a `frontend/src/tipos/facturas.ts`, iguales a `data-model.md`.
- [X] T017 [P] [US2] Crear `frontend/src/api/detalle-facturas.ts` con `obtenerLineas(id)` y `saludDetalle()`.
- [X] T018 [US2] En `frontend/src/componentes/DetalleFactura.tsx`: dos `useQuery` en paralelo (`['factura-cabecera', id, apertura]` y `['factura-lineas', id, apertura]`), una `InsigniaOrigen` con etiqueta "Cabecera" y otra "Líneas", un `EstadoError` con "Reintentar" para cada parte, y "Recargar" que repite las dos.
- [X] T019 [US2] Revisar que `backend/detalle-facturas-service/src` no tiene ninguna URL de `facturas-service`, ninguna petición HTTP saliente y ninguna lectura de claves `fact:` (principio X); solo se lo nombra en comentarios.

**Punto de control**: con un servicio apagado, el panel sigue mostrando lo del otro.

---

## Fase 5: Historia 3 — Origen y tiempo de las líneas (P2)

**Prueba independiente**: quickstart B2 y B7.

- [X] T020 [P] [US3] Ampliar `test/detalle.e2e-spec.ts` con un Redis simulado en memoria: la primera llamada guarda `detfact:item:10248` y sale de `postgres`, la segunda sale de `redis`; con Redis que lanza errores, 200 desde `postgres`.
- [X] T021 [US3] Comprobar con Redis detenido de verdad (`docker compose stop redis` en `docker-host/`) que el detalle responde, que hay una sola advertencia por caída sin claves y que se reconecta al encenderlo.

---

## Fase 6: Historia 4 — Salud del segundo microservicio (P3)

**Prueba independiente**: quickstart B6 y la franja de estado (quickstart C).

- [X] T022 [P] [US4] Ampliar `test/detalle.e2e-spec.ts`: `GET /api/detalle-facturas/salud` → 200 (no 400) con `servicio`, `entorno`, `redis{ok,ms,host}` y `postgres{ok,ms,host,lineas}`, `host` sin credenciales; con Redis caído, `redis.ok: false`.
- [X] T023 [US4] Crear `src/salud/salud.controller.ts` y `salud.module.ts`: `PING` a Redis y `SELECT count(*)::int AS lineas FROM order_details` en paralelo, con límite de 1,5 s cada uno, `Cache-Control: no-store` y `servicio: 'detalle-facturas-service'`.
- [X] T024 [US4] En `frontend/src/componentes/EstadoMaquinas.tsx`, consultar `saludFacturas` y `saludDetalle` cada 5 s y mostrar cada servicio por separado.

---

## Fase 7: Despliegue en la VM 1 y pulido

- [X] T025 [P] Crear `backend/detalle-facturas-service/Dockerfile` multi-etapa sobre `node:lts-slim` (`npm ci`, `npm run build`, imagen final con `dist/` y dependencias de producción, `CMD ["node", "dist/main.js"]`) y `.dockerignore`.
- [X] T026 Añadir el servicio `detalle-facturas-service` a `backend/docker-compose.yml` (`PORT: "3002"`, `NOMBRE_ENTORNO: VM1`, variables de `backend/.env`, sin `ports`, `restart: unless-stopped`) y como dependencia del gateway.
- [X] T027 Añadir `location /api/detalle-facturas { proxy_pass http://detalle-facturas-service:3002; }` en `backend/nginx.conf`.
- [X] T028 [P] Modo sin Docker: `backend/sin-docker/detalle-facturas-service.service` (systemd, `PORT=3002`, `EnvironmentFile` = `backend/.env`) y `location /api/detalle-facturas` → `127.0.0.1:3002` en `nginx-sin-docker.conf`.
- [X] T029 [P] Revisión LOPDP: ningún `logger` ni `console.log` de `backend/detalle-facturas-service/src` escribe claves de caché ni datos de clientes.
- [X] T030 Actualizar la documentación: `CLAUDE.md` raíz, `backend/CLAUDE.md`, `docs/arquitectura.md` y `README.md` con los dos microservicios.
- [X] T031 Puertas: `npm run build` y `npm test` en `backend/detalle-facturas-service/` y `backend/facturas-service/`, y `npm run build` en `frontend/`. `git status` sin `.env` ni `node_modules/`.

---

## Dependencias y orden de ejecución

- **Fase 1 → Fase 2 → historias.** US1 no depende de nada más que la Fase 2.
- **US2** necesita US1 y las tareas T050–T054 de [`001/tasks.md`](../001-consulta-facturas/tasks.md) (sacar las líneas de `facturas-service`).
- **US3** usa la caché de la Fase 2 sobre US1. **US4** es independiente de US1–US3 en el backend.
- **Fase 7** después de las historias.

### Archivos compartidos (sin [P] entre sí)

`test/detalle.e2e-spec.ts` (T010, T020, T022), `frontend/src/componentes/DetalleFactura.tsx` (T018) y
`EstadoMaquinas.tsx` (T024), `backend/docker-compose.yml` (T026).

## Correspondencia con los documentos

| Historia | Requisitos | Tareas | Evidencia |
|---|---|---|---|
| US1 Líneas | FR-001 a FR-005, FR-014 | T009–T014 | quickstart B1, B3, B4, B5 |
| US2 Juntar sin llamadas | FR-010, FR-011 | T015–T019 | quickstart C |
| US3 Origen y tiempo | FR-006 a FR-008 | T020–T021 | quickstart B2, B7 |
| US4 Salud | FR-009 | T022–T024 | quickstart B6 y franja |
| VM 1 | FR-012, FR-013 | T025–T031 | quickstart D |

## Notas

- [P] = otro archivo y sin dependencias pendientes. [USn] = trazabilidad con `spec.md`.
- No se toca `redis/` ni `postgres/`.
- Las contraseñas las pone el usuario en los `.env`; nunca se piden por chat.
