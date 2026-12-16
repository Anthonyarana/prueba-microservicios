# Plan de implementación: Consulta de facturas de Northwind

**Rama**: `001-consulta-facturas` (trabajo en `main`) | **Fecha**: 2026-12-11 | **Especificación**: [spec.md](spec.md)

**Entrada**: especificación de `specs/001-consulta-facturas/spec.md`, con 3 aclaraciones.

**Alcance**: **Entregable 1, todo en el host.** El despliegue en las VMs (`backend/docker-compose.yml`, `nginx.conf`,
`redis/`, `postgres/`) queda fuera de este plan.

## Resumen

Una página React muestra las facturas de Northwind (`orders`) en una tabla paginada con búsqueda, y el detalle
(`order_details`) en un panel lateral. Cada consulta indica si vino de Redis o de PostgreSQL y cuánto tardó, y
una franja muestra la salud de API, Redis y PostgreSQL. Los datos los sirve `facturas-service` (NestJS, solo
lectura): SQL explícito con `pg` sobre el usuario `nw_lector` y caché cache-aside con `ioredis`. En este entregable
todo corre en el host: el frontend con `npm run dev`, el servicio con `npm run start:dev`, y Redis y PostgreSQL en
Docker Desktop (`docker-host/`). Decisiones técnicas en [research.md](research.md).

> **Enmienda 2026-12-15 (constitución 2.0.0)**: las líneas del detalle (`order_details`) pasaron a
> `detalle-facturas-service` ([plan de 002](../002-detalle-facturas/plan.md)). Este servicio devuelve el listado y
> la cabecera (`GET /api/facturas/:id`, clave `fact:cab:{id}`). El frontend usa `VITE_API_FACTURAS_URL` y
> `VITE_API_DETALLE_URL`. Las pruebas del backend se migraron de Jest a Vitest y el proyecto usa NestJS 12.

## Contexto técnico

**Lenguaje/versión**: TypeScript estricto sobre Node.js 24 LTS (instalado: v24.12.0)

**Dependencias principales**:
- Backend: NestJS 12 (al planificar: 11), `pg`, `ioredis`, `class-validator`, `class-transformer`.
- Frontend: React 19 + Vite (`react-ts`), `@tanstack/react-query` v5, Tailwind CSS v4 (`@tailwindcss/vite`).

**Almacenamiento**: PostgreSQL 17 con Northwind (solo lectura, `nw_lector`) y Redis 7 como caché (TTL 60 s). Ambos
en Docker Desktop, publicados en `127.0.0.1`.

**Pruebas**:
- Backend: Vitest + `supertest` (al planificar: Jest). Unitarias y e2e con Redis y PostgreSQL simulados.
- Frontend: `npm run build` y los escenarios de [quickstart.md](quickstart.md).

**Plataforma**: host Windows 11 con PowerShell y un navegador de escritorio.

**Tipo de proyecto**: aplicación web (frontend + 2 microservicios; este plan cubre `facturas-service`).

**Objetivos de rendimiento**: primera carga del listado en menos de 2 s con la caché vacía (SC-001). Un acierto de
caché es más rápido que un fallo (SC-003).

**Restricciones**:
- Si Redis cae, se responde sin error (FR-011).
- No se registran datos personales.
- Sin ORM, sin login y sin librerías fuera del stack.
- Nada de IPs, puertos ni contraseñas en el código.

**Escala**: 830 facturas, 2155 líneas, 1 usuario de demostración, 3 endpoints y 1 página.

## Revisión de la constitución

*PUERTA: debe pasar antes de la Fase 0 y repetirse después de la Fase 1.*

| Principio | Cómo lo cumple el plan | Estado |
|---|---|---|
| I. Arquitectura de 4 máquinas | 1 microservicio y el flujo frontend → servicio → Redis/PostgreSQL. Cada carpeta pertenece a su máquina | ✅ |
| II. Entrega por fases | Solo el host. Sin cambios en `redis/`, `postgres/` ni `nginx.conf`. El Dockerfile se escribe pero no se usa | ✅ |
| III. Solo lectura, SQL explícito | 3 `SELECT` parametrizados en `facturas.repository.ts`, búsqueda con `ESCAPE` y sin ORM | ✅ |
| IV. El frontend solo habla con la API | Un único `src/api/cliente.ts` y tipos iguales a los DTO ([data-model.md](data-model.md)) | ✅ |
| V. Cache-aside seguro | `cache.service.ts`: `obtenerOCargar` con TTL; con un error de Redis se usa PostgreSQL; no cachea vacíos ni 404 | ✅ |
| VI. Observabilidad | `X-Origen-Dato` y `X-Tiempo-Ms` expuestas; `/salud` registrado antes de `:id`, con prueba e2e | ✅ |
| VII. Variables de entorno | Validación al arrancar; `process.loadEnvFile` nativo; `.env` ignorado por Git | ✅ |
| VIII. LOPDP | Logs sin clientes ni claves con búsqueda; nada de `console.log` de datos en el frontend | ✅ |
| IX. Simplicidad y calidad | Controlador → servicio → repositorio + DTO; pruebas por historia; stack cerrado | ✅ |

**Resultado**: pasa, sin violaciones. Se repitió la revisión después del diseño (Fase 1) y sigue sin violaciones.

## Estructura del proyecto

### Documentación (esta funcionalidad)

```text
specs/001-consulta-facturas/
├── spec.md              # Especificación (con aclaraciones)
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones técnicas
├── data-model.md        # Fase 1: entidades, DTO, claves de caché
├── quickstart.md        # Fase 1: escenarios de validación en el host
├── contracts/
│   └── api-facturas.md  # Fase 1: contrato HTTP
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks)
```

### Código fuente

```text
backend/facturas-service/
├── Dockerfile                       # listo para la fase VMs; no se usa en este entregable
├── .env.example                     # ya existe
├── package.json, tsconfig.json, nest-cli.json
├── src/
│   ├── main.ts                      # prefijo 'api/facturas', CORS + exposedHeaders, ValidationPipe
│   ├── app.module.ts                # importa SaludModule ANTES que FacturasModule
│   ├── config/configuracion.ts      # loadEnvFile + validación de variables
│   ├── postgres/postgres.service.ts # Pool (max 10, timeouts), consultar(sql, params), parser de date
│   ├── redis/redis.service.ts       # ioredis: maxRetriesPerRequest 1, enableOfflineQueue false
│   ├── cache/cache.service.ts       # obtenerOCargar(clave, ttl, cargador) → { datos, origen }
│   ├── facturas/
│   │   ├── facturas.module.ts
│   │   ├── facturas.controller.ts   # GET '' y GET ':id' + cabeceras
│   │   ├── facturas.service.ts      # claves fact:, medición de ms
│   │   ├── facturas.repository.ts   # TODO el SQL
│   │   └── dto/                     # ListarFacturasQueryDto, FacturaResumenDto, FacturaDetalleDto
│   └── salud/
│       ├── salud.module.ts
│       └── salud.controller.ts      # GET 'salud'
└── test/
    ├── cache.service.spec.ts        # hit, miss, Redis caído, no cachea vacíos
    ├── facturas.repository.spec.ts  # conversiones a number, escape de búsqueda
    └── facturas.e2e-spec.ts         # 400, 404, cabeceras, /salud ≠ /:id

frontend/
├── CLAUDE.md                        # ya existe; no se borra
├── .env.local                       # no se sube a Git
├── vite.config.ts                   # plugin react + tailwindcss
└── src/
    ├── main.tsx                     # QueryClientProvider (staleTime 0, gcTime 0)
    ├── App.tsx                      # una página: franja + tabla + panel lateral
    ├── index.css                    # @import "tailwindcss"
    ├── api/cliente.ts               # fetch no-store, lee las cabeceras y da errores en español
    ├── api/facturas.ts              # listarFacturas, obtenerFactura, salud (o datos de prueba)
    ├── api/datosDePrueba.ts         # 5 facturas reales, incluida la 10248
    ├── tipos/facturas.ts            # iguales a data-model.md
    ├── utilidades/formato.ts        # montos 1.234,56 / fechas dd/mm/aaaa / descuento %
    └── componentes/
        ├── EstadoMaquinas.tsx       # franja, refetch cada 5 s
        ├── TablaFacturas.tsx        # paginación, buscador (Enter/botón), Recargar
        ├── DetalleFactura.tsx       # panel lateral, Recargar propio
        └── InsigniaOrigen.tsx       # Redis / PostgreSQL / Datos de prueba + ms
```

**Decisión de estructura**: se usa la estructura de carpetas que ya fijan `backend/facturas-service/CLAUDE.md` y
`frontend/CLAUDE.md`. Solo se añade `utilidades/formato.ts`, para no repetir el formato de montos y fechas. Las
pruebas del backend van en `test/`, la carpeta por defecto de Nest.

## Orden de construcción (según `PLAN.md`)

| Fase | Paso de PLAN.md | Qué se hace | Requisito |
|---|---|---|---|
| A | Paso 1–2 | Frontend con datos de prueba: historias 1, 2, 3 y la insignia "Datos de prueba" | Node ✅ |
| B | Paso 3–4 | `docker-host`: Northwind + `nw_lector` + Redis | **Instalar Docker Desktop** (falta) |
| C | Paso 5 | `facturas-service`: historias 1–5 del lado del servidor y pruebas | B lista |
| D | Paso 6 | Frontend contra el servicio: insignia real y franja | C lista |

Cada fase termina con la evidencia de [quickstart.md](quickstart.md) y espera la confirmación del usuario.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Docker Desktop no instalado | Se avisa en el Paso 3 con las instrucciones de `PLAN.md`; las fases A y C (pruebas con simulaciones) no dependen de él |
| Las fechas se corren un día por la zona horaria | Parser de `date` como texto (research §5) |
| `/salud` capturada por `/:id` | Orden de los módulos + prueba e2e (research §3) |
| VirtualBox y Docker Desktop lentos a la vez | Apagar las VMs durante este entregable |

## Seguimiento de complejidad

Sin violaciones de la constitución: no aplica.
