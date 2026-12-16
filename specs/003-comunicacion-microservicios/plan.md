# Plan de implementación: Comunicación entre los dos microservicios

**Rama**: `003-comunicacion-microservicios` (trabajo en `main`) | **Fecha**: 2026-12-15 | **Especificación**: [spec.md](spec.md)

**Entrada**: especificación de `specs/003-comunicacion-microservicios/spec.md` y constitución 3.0.0 (principio X).

**Alcance**: `facturas-service` (llamada al detalle, factura completa, salud), el frontend (una petición por
factura, aviso de líneas no disponibles, tarjeta de la comunicación), la configuración de la VM 1 (compose y
unidad systemd) y la documentación que describía la regla anterior. `detalle-facturas-service` no cambia de
comportamiento (solo comentarios y documentación). Nginx, `redis/`, `postgres/` y los firewalls no cambian.

## Resumen

`GET /api/facturas/:id` pasa a devolver la factura completa. `facturas-service` busca la cabecera como hoy
(cache-aside `fact:cab:{id}`) y, si existe, llama por HTTP a `detalle-facturas-service`
(`${DETALLE_FACTURAS_URL}/api/detalle-facturas/{id}`) con el `fetch` de Node.js y un límite de 2 s. Si el detalle
no responde, responde con error o tarda demasiado, `facturas-service` responde 200 con la cabecera y las líneas
marcadas como no disponibles, con su motivo. Cada llamada queda en el log, la respuesta informa el origen y el
tiempo de cada parte y la salud de `facturas-service` incluye el estado del detalle. El frontend hace una sola
petición por factura. Decisiones en [research.md](research.md).

## Contexto técnico

**Lenguaje/versión**: TypeScript estricto sobre Node.js 24 LTS (`fetch` y `AbortSignal.timeout` nativos), módulos ES.

**Dependencias principales**: NestJS 12, `pg`, `ioredis`, `class-validator` (sin ninguna nueva). Frontend: React,
Vite, TanStack Query, Tailwind (sin ninguna nueva).

**Almacenamiento**: sin cambios. PostgreSQL/Northwind (solo lectura) y Redis (TTL 60 s), cada servicio con su prefijo.

**Pruebas**: Vitest + `supertest`; servidor HTTP de prueba con `node:http` para simular el detalle (research §11).

**Plataforma**: host Windows 11 (desarrollo) y VM 1 Ubuntu (systemd o Docker).

**Tipo de proyecto**: aplicación web con 2 microservicios que ahora se comunican.

**Objetivos de rendimiento**: con todo encendido, la llamada interna añade pocos milisegundos (misma máquina);
con el detalle colgado, la factura responde en ≤ 2 s + el tiempo de la cabecera (SC-003).

**Restricciones**:
- Dependencia en un solo sentido; el detalle no llama a nadie.
- La llamada no pasa por Nginx y su dirección viene de `DETALLE_FACTURAS_URL`.
- Degradación, nunca fallo en cascada; sin reintentos automáticos.
- La respuesta completa no se cachea; nadie lee las claves del otro.
- Sin datos de clientes en el log de la llamada.

**Escala**: 1 endpoint cambia, 1 servicio nuevo dentro de `facturas-service`, 2 variables nuevas, 1 componente del
frontend reescrito y otro ampliado.

## Revisión de la constitución (3.0.0)

*PUERTA: debe pasar antes de la Fase 0 y repetirse después de la Fase 1.*

| Principio | Cómo lo cumple el plan | Estado |
|---|---|---|
| I. Arquitectura de 4 máquinas | La llamada es interna a la VM 1; no cambian máquinas, IPs ni puertos abiertos | ✅ |
| II. Entrega por fases | Mismo código en host y VM 1; solo cambia `DETALLE_FACTURAS_URL` (research §7) | ✅ |
| III. Solo lectura, SQL explícito | Sin SQL nuevo; `facturas-service` no lee `order_details` para las líneas | ✅ |
| IV. El frontend solo habla con la API | Una petición a `facturas-service` por factura; `VITE_API_DETALLE_URL` solo para la salud del detalle | ✅ |
| V. Cache-aside seguro | Cada servicio cachea lo suyo; la factura completa no se cachea (research §6) | ✅ |
| VI. Observabilidad | `X-Origen-Dato`/`X-Tiempo-Ms` más `X-Origen-Lineas`/`X-Tiempo-Llamada-Ms`; log de cada llamada; `detalle` en `/salud`; insignias y tarjeta nueva | ✅ |
| VII. Variables de entorno | `DETALLE_FACTURAS_URL` obligatoria y validada, `DETALLE_TIMEOUT_MS` opcional; valores en `.env`, compose y unidad systemd | ✅ |
| VIII. LOPDP | El log registra ruta, código y ms; nunca el cuerpo ni nombres | ✅ |
| IX. Simplicidad y calidad | `fetch` nativo, sin librerías; pruebas unitarias y e2e con servidor de prueba real | ✅ |
| X. Comunicación controlada | Un sentido, límite de 2 s, degradación con motivo, sin pasar por Nginx, sin leer la caché del otro | ✅ |

**Resultado**: pasa, sin violaciones. Se repitió después del diseño (data-model y contrato) y sigue sin violaciones.

## Estructura del proyecto

### Documentación (esta funcionalidad)

```text
specs/003-comunicacion-microservicios/
├── spec.md                          # Especificación
├── plan.md                          # Este archivo
├── research.md                      # Fase 0: 12 decisiones técnicas
├── data-model.md                    # Fase 1: FacturaCompletaDto, llamada interna, salud, configuración
├── quickstart.md                    # Fase 1: validación en host, VM 1 sin Docker y con Docker
├── contracts/
│   └── api-facturas-completa.md     # Fase 1: GET /api/facturas/:id, llamada interna, salud
├── checklists/
│   └── requirements.md
└── tasks.md                         # Fase 2 (/speckit-tasks)
```

### Código fuente (lo que cambia)

```text
backend/facturas-service/
├── .env.example                          # + DETALLE_FACTURAS_URL=http://localhost:3002, DETALLE_TIMEOUT_MS=2000
├── src/
│   ├── main.ts                           # exposedHeaders + X-Origen-Lineas, X-Tiempo-Llamada-Ms
│   ├── app.module.ts                     # importa DetalleClienteModule
│   ├── config/configuracion.ts           # detalleUrl (obligatoria, http/https), detalleTimeoutMs (2000)
│   ├── detalle-cliente/                  # NUEVO
│   │   ├── detalle-cliente.module.ts
│   │   ├── detalle-cliente.service.ts    # obtenerLineas(id) → ResultadoDetalle (nunca lanza) + log; salud()
│   │   └── dto/linea-factura.dto.ts      # copia de LineaFacturaDto del detalle
│   ├── facturas/
│   │   ├── dto/factura-completa.dto.ts   # NUEVO: FacturaCompletaDto, BloqueLineas, LlamadaInterna
│   │   ├── facturas.service.ts           # obtener(id): cabecera → (si existe) llamada → FacturaCompleta
│   │   └── facturas.controller.ts        # cabeceras nuevas
│   └── salud/salud.controller.ts         # + detalle: { ok, ms, host }
└── test/
    ├── servidor-detalle-falso.ts         # NUEVO: node:http que imita al detalle (ok, 404, 500, lento, inválido)
    ├── detalle-cliente.service.spec.ts   # NUEVO
    ├── configuracion.spec.ts             # + casos de las 2 variables
    └── facturas.e2e-spec.ts              # factura completa, degradación, 404/400 sin llamada, salud

backend/detalle-facturas-service/         # sin cambios de comportamiento; comentarios, CLAUDE.md y 1 prueba de configuración (US5)

frontend/src/
├── tipos/facturas.ts                     # FacturaCompleta, BloqueLineas, LlamadaInterna; SaludFacturas.detalle
├── api/facturas.ts                       # obtenerFactura(id) (sustituye a obtenerCabecera)
├── api/detalle-facturas.ts               # queda solo saludDetalle()
└── componentes/
    ├── DetalleFactura.tsx                # 1 useQuery; insignias Cabecera, Líneas, Llamada interna; aviso + Reintentar
    └── EstadoMaquinas.tsx                # línea "→ Detalle (interna)" en la tarjeta Facturas

backend/
├── docker-compose.yml                    # facturas-service: DETALLE_FACTURAS_URL=http://detalle-facturas-service:3002, depends_on
└── sin-docker/facturas-service.service   # Environment=DETALLE_FACTURAS_URL=http://127.0.0.1:3002
```

### Documentación del proyecto que se actualiza

`backend/CLAUDE.md`, `backend/facturas-service/CLAUDE.md`, `backend/detalle-facturas-service/CLAUDE.md`,
`frontend/CLAUDE.md`, `.claude/skills/endpoint-cache-aside/SKILL.md`, `README.md`, `docs/arquitectura.md`,
`docs/demostracion-desktop.md`, `docs/demostracion-servidor.md`, `docs/guia-vm1-sin-docker.md` (si menciona la
regla) y notas de enmienda en `specs/001` y `specs/002`. Al final, el documento Word del sistema con capturas
nuevas (fuera del repositorio).

**Decisión de estructura**: la llamada vive en un módulo propio (`detalle-cliente/`), para que el servicio de
facturas solo coordine y todo lo de "hablar con el otro" (URL, límite, motivos, log) esté en un archivo.

## Orden de construcción

| Fase | Qué se hace | Requisito |
|---|---|---|
| A | Configuración (`DETALLE_FACTURAS_URL`, `DETALLE_TIMEOUT_MS`) y sus pruebas | — |
| B | `DetalleClienteService` + servidor de prueba + pruebas unitarias | A |
| C | Factura completa en `facturas-service` (DTO, servicio, controlador, CORS) + e2e | B |
| D | Salud con `detalle` + e2e | B |
| E | Frontend: tipos, `obtenerFactura`, `DetalleFactura.tsx`, `EstadoMaquinas.tsx` | C y D |
| F | VM 1: compose, unidad systemd, `.env.example` | C |
| G | Documentación del proyecto y enmiendas de 001/002 | E y F |
| H | Validación en la VM 1 (quickstart C y D) y, después, el documento Word con capturas nuevas | G |

Cada fase termina con la evidencia de [quickstart.md](quickstart.md) y espera la confirmación del usuario.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| El detalle colgado deja peticiones de facturas esperando | `AbortSignal.timeout` cancela la petición a los 2 s (research §2); escenario C7 |
| La unidad systemd instalada en la VM 1 no tiene la variable nueva y `facturas-service` no arranca | El error dice qué variable falta; el quickstart C indica reinstalar las unidades (`instalar.sh`) |
| Se cachea una respuesta sin líneas | La factura completa no se cachea (research §6) y hay prueba e2e |
| Las dos copias de `LineaFacturaDto` se desalinean | La prueba e2e compara la forma; los dos `CLAUDE.md` de los servicios lo avisan |
| `X-Tiempo-Ms` cambia de significado (ahora incluye la llamada) | Se documenta en el contrato; la insignia de la cabecera usa `msCabecera` del cuerpo |
| Las guías y el documento Word siguen diciendo "no se llaman" | Fase G con lista de archivos; Word en la fase H con capturas nuevas |

## Seguimiento de complejidad

Sin violaciones de la constitución: no aplica. El único elemento nuevo es el módulo `detalle-cliente/`, que
concentra la comunicación en un archivo.
