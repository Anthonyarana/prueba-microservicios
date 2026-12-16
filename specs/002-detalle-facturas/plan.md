# Plan de implementación: Detalle de facturas de Northwind (microservicio 2)

**Rama**: `002-detalle-facturas` (trabajo en `main`) | **Fecha**: 2026-12-15 | **Especificación**: [spec.md](spec.md)

**Entrada**: especificación de `specs/002-detalle-facturas/spec.md`, con 4 aclaraciones.

**Alcance**: el microservicio `detalle-facturas-service`, su parte en el frontend (cabecera y líneas en paralelo) y
su lugar en la VM 1 (gateway, Docker Compose y modo sin Docker). Lo demás de la fase VMs (`redis/`, `postgres/`)
no cambia.

## Resumen

`detalle-facturas-service` es un NestJS de solo lectura que devuelve las líneas de una factura (`order_details` con
el nombre de `products`) y su total, con caché cache-aside en Redis (`detfact:item:{id}`), las cabeceras
`X-Origen-Dato` y `X-Tiempo-Ms` y su ruta `/salud`. Tiene la misma estructura que `facturas-service` (config,
postgres, redis, cache, salud) y un módulo `detalle/`. No llama a `facturas-service`: el panel de detalle del
frontend pide la cabecera a uno y las líneas al otro a la vez. En el host corre en el puerto 3002; en la VM 1,
detrás de Nginx en `/api/detalle-facturas`. Decisiones técnicas en [research.md](research.md).

## Contexto técnico

**Lenguaje/versión**: TypeScript estricto sobre Node.js 24 LTS, módulos ES (`"type": "module"`).

**Dependencias principales**: NestJS 12, `pg`, `ioredis`, `class-validator`, `class-transformer` (las mismas que
`facturas-service`, sin ninguna nueva).

**Almacenamiento**: PostgreSQL con Northwind (solo lectura, `nw_lector`) y Redis como caché (TTL 60 s). Comparte
las dos instancias con `facturas-service`.

**Pruebas**: Vitest + `supertest`, unitarias y e2e con Redis y PostgreSQL simulados. Lint con oxlint.

**Plataforma**: host Windows 11 (desarrollo) y VM 1 Ubuntu (Docker o systemd).

**Tipo de proyecto**: aplicación web con 2 microservicios; este plan cubre el segundo.

**Objetivos de rendimiento**: un acierto de caché es más rápido que un fallo (SC-003); `/salud` responde en menos
de 1,5 s aunque un componente esté caído.

**Restricciones**:
- Sin llamadas a `facturas-service` (principio X).
- Solo `order_details` y `products`.
- Si Redis cae, se responde sin error.
- Sin datos personales en logs.
- Nada de IPs, puertos ni contraseñas en el código.

**Escala**: 2155 líneas, 2 endpoints, 1 consulta SQL.

## Revisión de la constitución (2.0.0)

*PUERTA: debe pasar antes de la Fase 0 y repetirse después de la Fase 1.*

| Principio | Cómo lo cumple el plan | Estado |
|---|---|---|
| I. Arquitectura de 4 máquinas | Segundo microservicio de la VM 1, detrás del gateway; carpeta `backend/detalle-facturas-service/` | ✅ |
| II. Entrega por fases | Host: puerto 3002 y su `.env`. VM 1: mismo código, variables del compose o de systemd | ✅ |
| III. Solo lectura, SQL explícito | Un único `SELECT` parametrizado (`SQL_LINEAS`) en `detalle.repository.ts`; sin ORM | ✅ |
| IV. El frontend solo habla con la API | `cliente.ts` con `VITE_API_DETALLE_URL`; `api/detalle-facturas.ts`; tipos iguales a los DTO | ✅ |
| V. Cache-aside seguro | Prefijo `detfact:`, TTL, degradación a PostgreSQL, sin cachear 404 | ✅ |
| VI. Observabilidad | Cabeceras de demostración, `/api/detalle-facturas/salud` antes de `/:id`, insignia "Líneas" | ✅ |
| VII. Variables de entorno | Mismas 6 variables validadas; `.env` fuera de Git; `.env.example` con `PORT=3002` | ✅ |
| VIII. LOPDP | Las líneas no tienen datos de clientes; los logs no incluyen claves ni datos | ✅ |
| IX. Simplicidad y calidad | Controlador → servicio → repositorio + DTO; 4 suites de Vitest; sin dependencias nuevas | ✅ |
| X. Sin llamadas entre microservicios | El servicio no conoce a `facturas-service`; el frontend junta las respuestas | ✅ |

**Resultado**: pasa, sin violaciones. Se repitió después del diseño y sigue sin violaciones.

## Estructura del proyecto

### Documentación (esta funcionalidad)

```text
specs/002-detalle-facturas/
├── spec.md                       # Especificación (con aclaraciones)
├── plan.md                       # Este archivo
├── research.md                   # Fase 0: decisiones técnicas
├── data-model.md                 # Fase 1: tablas, DTO, claves de caché, ejemplos
├── quickstart.md                 # Fase 1: escenarios de validación (host y VM 1)
├── contracts/
│   └── api-detalle-facturas.md   # Fase 1: contrato HTTP
├── checklists/
│   └── requirements.md
└── tasks.md                      # Fase 2 (/speckit-tasks)
```

### Código fuente

```text
backend/detalle-facturas-service/
├── CLAUDE.md                        # reglas del servicio
├── Dockerfile, .dockerignore        # imagen multi-etapa node:lts-slim
├── .env.example                     # PORT=3002
├── package.json, tsconfig*.json, nest-cli.json, vitest.config*.ts, .oxlintrc.json
├── src/
│   ├── main.ts                      # prefijo 'api/detalle-facturas', CORS + exposedHeaders, ValidationPipe
│   ├── app.module.ts                # SaludModule ANTES que DetalleModule
│   ├── config/                      # configuracion.ts (loadEnvFile + validación), config.module.ts
│   ├── postgres/                    # Pool, consultar(sql, params), host sin credenciales
│   ├── redis/                       # ioredis con degradación rápida, get/set con EX/ping
│   ├── cache/cache.service.ts       # obtenerOCargar(clave, ttl, cargador, esVacio?)
│   ├── detalle/
│   │   ├── detalle.module.ts
│   │   ├── detalle.controller.ts    # GET ':id' + cabeceras
│   │   ├── detalle.service.ts       # clave detfact:item:{id}, totalLineas, 404
│   │   ├── detalle.repository.ts    # SQL_LINEAS (todo el SQL)
│   │   └── dto/detalle-factura.dto.ts
│   └── salud/                       # GET 'salud': PING + count(*) de order_details
└── test/
    ├── cache.service.spec.ts
    ├── configuracion.spec.ts
    ├── detalle.repository.spec.ts
    └── detalle.e2e-spec.ts

frontend/src/
├── api/cliente.ts                   # URL base por servicio: 'facturas' | 'detalle'
├── api/detalle-facturas.ts          # obtenerLineas(id), saludDetalle()
├── tipos/facturas.ts                # LineaFactura, LineasDeFactura, SaludDetalle
└── componentes/
    ├── DetalleFactura.tsx           # 2 useQuery en paralelo, 2 insignias, 2 errores
    └── EstadoMaquinas.tsx           # salud de los 2 servicios cada 5 s

backend/
├── docker-compose.yml               # servicio detalle-facturas-service sin "ports"
├── nginx.conf                       # location /api/detalle-facturas
├── .env.example                     # compartido por los 2 contenedores
└── sin-docker/                      # detalle-facturas-service.service + nginx-sin-docker.conf
```

**Decisión de estructura**: se copia la estructura de `facturas-service` en lugar de compartir código, para que
cada servicio se construya y se despliegue solo (research §4).

## Orden de construcción

| Fase | Qué se hace | Requisito |
|---|---|---|
| A | Crear el proyecto copiando la base de `facturas-service` (config, postgres, redis, cache, salud) | 001 implementada |
| B | Módulo `detalle/` (DTO, repositorio, servicio, controlador) y pruebas | A |
| C | Sacar las líneas de `facturas-service` (tareas T050–T053 de 001) | B |
| D | Frontend: `cliente.ts` con 2 URLs, `api/detalle-facturas.ts`, `DetalleFactura.tsx`, `EstadoMaquinas.tsx` | B y C |
| E | VM 1: Dockerfile, compose, Nginx y modo sin Docker | D |

Cada fase termina con la evidencia de [quickstart.md](quickstart.md) y espera la confirmación del usuario.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Los totales del listado (servicio 1) y del detalle (servicio 2) no coinciden | Mismo cálculo en SQL con `ROUND(...::numeric, 2)` (research §5) y escenario B8 del quickstart |
| `/salud` capturada por `/:id` | Orden de módulos + prueba e2e |
| Dos `.env` en el host con claves distintas | `.env.example` indica copiar las del otro servicio; en la VM 1 hay un solo `backend/.env` |
| Los dos modos de la VM 1 usan el puerto 80 | `backend/sin-docker/cambiar-modo.sh` para nunca tener los dos encendidos |

## Seguimiento de complejidad

Sin violaciones de la constitución: no aplica. El código repetido entre los dos servicios (config, postgres,
redis, cache, salud) es intencional y se justifica en research §4.
