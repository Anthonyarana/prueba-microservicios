---
description: "Lista de tareas de la funcionalidad 003-comunicacion-microservicios (facturas-service llama a detalle-facturas-service)"
---

# Tareas: Comunicación entre los dos microservicios

**Entrada**: documentos de diseño en `specs/003-comunicacion-microservicios/`

**Prerrequisitos**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md),
[contracts/api-facturas-completa.md](contracts/api-facturas-completa.md), [quickstart.md](quickstart.md)

**Pruebas**: la constitución (principio IX) pide pruebas por historia: Vitest + `supertest`, con Redis y PostgreSQL
simulados y un servidor HTTP de prueba (`node:http`) que hace de `detalle-facturas-service` (research §11).
Frontend: `npm run build` y los escenarios de `quickstart.md`.

## Formato: `[ID] [P?] [Historia] Descripción`

- **[P]**: se puede hacer en paralelo (otro archivo y sin dependencias pendientes)
- **[USn]**: historia de usuario de `spec.md`
- Rutas relativas a la raíz del repositorio. `FS` = `backend/facturas-service`, `DS` = `backend/detalle-facturas-service`,
  `FE` = `frontend`

---

## Fase 1: Preparación

**Propósito**: variables nuevas y ejemplo de configuración (sin dependencias nuevas).

- [X] T001 Añadir a `backend/facturas-service/.env.example` las líneas `DETALLE_FACTURAS_URL=http://localhost:3002` (URL base del detalle, sin `/api`) y `DETALLE_TIMEOUT_MS=2000`, con un comentario en español que diga que es la dirección del otro microservicio y que en la VM 1 la pone la unidad systemd o el compose.

---

## Fase 2: Base común (bloquea a todas las historias)

**Propósito**: configuración validada y el cliente que habla con el detalle. Sin esto ninguna historia funciona.

- [X] T002 En `backend/facturas-service/src/config/configuracion.ts`: añadir a `Configuracion` los campos `detalleUrl: string` y `detalleTimeoutMs: number`; añadir `DETALLE_FACTURAS_URL` a `REQUERIDAS`; validar que sea una URL `http://` o `https://` (si no: `Error('La variable de entorno DETALLE_FACTURAS_URL debe ser una URL http:// o https://')`) y quitarle la barra final; `DETALLE_TIMEOUT_MS` es opcional, "2000 por defecto", y si viene debe ser entero positivo (reutilizar `enteroPositivo`).
- [X] T003 [P] Ampliar `backend/facturas-service/test/configuracion.spec.ts`: falta `DETALLE_FACTURAS_URL` → error con el nombre; `ftp://x` → error; `http://localhost:3002/` → `detalleUrl` sin barra final; sin `DETALLE_TIMEOUT_MS` → 2000; `DETALLE_TIMEOUT_MS=abc` y `0` → error.
- [X] T004 Actualizar el objeto `config` de prueba en `backend/facturas-service/test/facturas.e2e-spec.ts` con `detalleUrl` y `detalleTimeoutMs` (los valores reales los pone el servidor de prueba de T007) para que la suite siga compilando.
- [X] T005 [P] Crear `backend/facturas-service/src/detalle-cliente/dto/linea-factura.dto.ts` con `LineaFacturaDto` copiado de `backend/detalle-facturas-service/src/detalle/dto/detalle-factura.dto.ts` (mismos campos y comentarios: `productId`, `producto`, `precioUnitario`, `cantidad`, `descuento`, `subtotal`) y un comentario que diga que es una copia intencional y debe coincidir con la del detalle.
- [X] T006 [P] Crear `backend/facturas-service/src/facturas/dto/factura-completa.dto.ts` con los tipos de [data-model.md](data-model.md) §2: `FacturaCompletaDto` (`cabecera`, `origenCabecera: 'redis' | 'postgres'`, `msCabecera`, `lineas: BloqueLineas`, `llamada: LlamadaInterna`); `BloqueLineas` = `{ disponible: true, lineas, totalLineas, origen, ms }` | `{ disponible: false, motivo: 'inaccesible' | 'tiempo-agotado' | 'error' | 'sin-lineas', mensaje }`; `LlamadaInterna` = `{ servicio: 'detalle-facturas-service', ruta, estado: number | null, ms }`.
- [X] T007 [P] Crear `backend/facturas-service/test/servidor-detalle-falso.ts`: servidor `node:http` en el puerto 0 (libre) que imita a `detalle-facturas-service` según un modo configurable: `ok` (200 con el `DetalleFacturaDto` de la 10248: 3 líneas, `totalLineas` 440, cabeceras `X-Origen-Dato: postgres`, `X-Tiempo-Ms: 7`), `404`, `500`, `invalido` (200 con `{"hola":1}`), `lento` (no responde nunca), y su `/api/detalle-facturas/salud` (200). Debe contar las peticiones recibidas, devolver su URL base y poder cerrarse (para simular "apagado").
- [X] T008 Crear `backend/facturas-service/src/detalle-cliente/detalle-cliente.service.ts` con `obtenerLineas(id): Promise<ResultadoDetalle>` (data-model §3) que **nunca lanza**: `fetch(`${detalleUrl}/api/detalle-facturas/${id}`, { signal: AbortSignal.timeout(detalleTimeoutMs) })`; mide `msLlamada` con `performance.now()`; mapea según research §3: `TypeError` → `inaccesible` (estado `null`), error con `name === 'TimeoutError'` → `tiempo-agotado` (estado `null`), 404 → `sin-lineas`, otro no-2xx → `error`, cuerpo sin `lineas` (lista) o sin `totalLineas` (número) → `error`; si va bien, `origen` y `ms` salen de las cabeceras `X-Origen-Dato` y `X-Tiempo-Ms` del detalle. Mensajes exactos de data-model §2 (`El servicio de detalle no responde (apagado o inaccesible)`, `El servicio de detalle tardó más de {N} ms`, `El servicio de detalle respondió con un error`, `La factura no tiene líneas`). Además registra **cada** llamada con `Logger` (contexto `DetalleCliente`) según la tabla del [contrato §2](contracts/api-facturas-completa.md): `GET /api/detalle-facturas/{id} → 200 en N ms` (nivel `log`) y, en los fallos, `→ 404 en N ms` / `→ 500 en N ms`, `→ respuesta no válida en N ms`, `→ inaccesible en N ms`, `→ tiempo agotado (N ms)` (nivel `warn`); nunca el host, el cuerpo ni datos de clientes. Comentarios en español que expliquen cada caso.
- [X] T009 Crear `backend/facturas-service/src/detalle-cliente/detalle-cliente.module.ts` que exporte `DetalleClienteService`, e importarlo en `backend/facturas-service/src/app.module.ts` (y en `FacturasModule`/`SaludModule` si hace falta para la inyección).
- [X] T010 Crear `backend/facturas-service/test/detalle-cliente.service.spec.ts` usando el servidor de T007: `ok` → disponible con 3 líneas, total 440, origen `postgres`, ms 7, estado 200; `404` → `sin-lineas`; `500` → `error` con estado 500; `invalido` → `error`; `lento` con `detalleTimeoutMs: 200` → `tiempo-agotado` en menos de 1 s; servidor cerrado → `inaccesible` con estado `null`. Comprobar que ningún caso lanza.

**Punto de control**: `cd backend/facturas-service; npm run build; npm test` en verde.

---

## Fase 3: Historia 1 — Abrir una factura completa con una sola petición (P1) 🎯 MVP

**Objetivo**: `GET /api/facturas/:id` devuelve cabecera + líneas obtenidas del detalle; el frontend hace una sola petición.

**Prueba independiente**: quickstart B1, B2 (línea de la llamada en el log, que ya escribe T008), B4, B5 y B9.

- [X] T011 [US1] Reescribir `obtener(id)` en `backend/facturas-service/src/facturas/facturas.service.ts`: (1) cabecera con el cache-aside actual (`fact:cab:${id}`), midiendo `msCabecera`; (2) si es `null` → `NotFoundException('Factura no encontrada')` **sin llamar al detalle**; (3) si existe → `await detalleCliente.obtenerLineas(id)`; (4) armar `FacturaCompletaDto` (data-model §2) y devolver también el tiempo total. La respuesta completa **no** se guarda en Redis. Actualizar el comentario de cabecera del archivo (ya no dice "sin líneas").
- [X] T012 [US1] En `backend/facturas-service/src/facturas/facturas.controller.ts`: `GET :id` devuelve `FacturaCompletaDto`; `X-Origen-Dato` = origen de la cabecera y `X-Tiempo-Ms` = tiempo total; actualizar el comentario de la ruta (ya no remite a `GET /api/detalle-facturas/:id` para las líneas). La validación del id (400) no cambia y ocurre antes de cualquier llamada.
- [X] T013 [US1] Casos e2e en `backend/facturas-service/test/facturas.e2e-spec.ts` (sustituyen a "10248 → 200 con la cabecera (sin líneas…)") con el servidor falso en modo `ok`: 10248 → 200 con `cabecera` de VINET, `lineas.disponible: true`, 3 líneas con la misma forma que `LineaFacturaDto`, `totalLineas` 440, `llamada.estado` 200 y `llamada.ruta` `/api/detalle-facturas/10248`; el servidor recibió **1** petición; 99999 → 404 y **0** peticiones al detalle; `abc`, `0`, `-1` → 400 y 0 peticiones; tras pedir 10248 en Redis solo existe `fact:cab:10248` (la respuesta completa no se cachea).
- [X] T014 [P] [US1] En `frontend/src/tipos/facturas.ts`: añadir `FacturaCompleta`, `BloqueLineas` y `LlamadaInterna` con la misma forma que los DTO de T006; quitar `LineasDeFactura` si queda sin uso; actualizar el comentario de cabecera del archivo.
- [X] T015 [US1] En `frontend/src/api/facturas.ts`: sustituir `obtenerCabecera` por `obtenerFactura(id): Promise<ConOrigen<FacturaCompleta>>` (`GET /facturas/:id`). En `frontend/src/api/detalle-facturas.ts`: borrar `obtenerLineas` (queda solo `saludDetalle`) y cambiar el comentario "no se llaman entre sí" por "las líneas las pide facturas-service; desde el navegador solo se consulta la salud".
- [X] T016 [US1] Reescribir la carga de datos de `frontend/src/componentes/DetalleFactura.tsx`: **un** `useQuery` (`['factura', orderId, apertura]` → `obtenerFactura`); la cabecera sale de `datos.cabecera`, las líneas y el total de `datos.lineas` cuando `disponible` es `true`, el flete de la cabecera; "Recargar" vuelve a pedir la factura completa; un error de la petición (400/404/500/sin conexión) se muestra con `EstadoError` (`servicio="facturas-service"`). Actualizar el comentario del componente (ya no junta dos servicios).
- [X] T017 [US1] Actualizar los comentarios de `frontend/src/api/cliente.ts` (`VITE_API_DETALLE_URL` → "salud de detalle-facturas-service") y comprobar `cd frontend; npm run build`.

**Punto de control**: quickstart A, B1, B2, B4, B5 y B9.

---

## Fase 4: Historia 2 — La factura se abre aunque falle el detalle (P1)

**Objetivo**: degradación con motivo, sin fallo en cascada.

**Prueba independiente**: quickstart B6, B7 y B10.

- [X] T018 [US2] Casos e2e en `backend/facturas-service/test/facturas.e2e-spec.ts`: servidor falso cerrado → 10248 da **200** con la cabecera, `lineas: { disponible: false, motivo: 'inaccesible' }` y `llamada.estado: null`; modo `lento` (con `detalleTimeoutMs: 200`) → 200 con `tiempo-agotado` en menos de 1 s; modo `500` → `error`; modo `404` → `sin-lineas`; con el detalle cerrado, `GET /api/facturas` (listado) responde 200 igual que siempre y el servidor no recibió peticiones; después de una respuesta sin líneas, al volver el detalle la siguiente petición sí trae líneas (no se cacheó la degradación).
- [X] T019 [US2] En `frontend/src/componentes/DetalleFactura.tsx`: si `datos.lineas.disponible` es `false`, mostrar la cabecera normal y, en el lugar de las líneas, un aviso con `datos.lineas.mensaje` y un botón "Reintentar" que vuelve a pedir la factura completa (reutilizar `EstadoError` con `servicio="detalle-facturas-service"` o un aviso equivalente en ámbar, para distinguirlo de un error total). Sin líneas no se muestra la fila "Total"; el flete sí.

**Punto de control**: quickstart B6, B7 y B10.

---

## Fase 5: Historia 3 — Ver la comunicación en pantalla y dentro de la VM 1 (P2)

**Objetivo**: origen y tiempo de cada parte, cabeceras HTTP nuevas y prueba del log de cada llamada (el log lo escribe T008).

**Prueba independiente**: quickstart B3 y C1–C5.

- [X] T020 [US3] Ampliar `backend/facturas-service/test/detalle-cliente.service.spec.ts` con un espía sobre `Logger.prototype.log` y `Logger.prototype.warn`: cada caso de T010 escribe **exactamente una** línea con la ruta `/api/detalle-facturas/10248` y el código o el motivo (`200` con nivel `log`; `404`, `500`, `respuesta no válida`, `inaccesible`, `tiempo agotado` con nivel `warn`), y ninguna línea contiene el host del servidor de prueba, `VINET` ni nombres de productos.
- [X] T021 [US3] En `backend/facturas-service/src/facturas/facturas.controller.ts` añadir las cabeceras `X-Origen-Lineas` (`redis` | `postgres` | `no-disponible`) y `X-Tiempo-Llamada-Ms`; en `backend/facturas-service/src/main.ts` ampliar `exposedHeaders` a `['X-Origen-Dato', 'X-Tiempo-Ms', 'X-Origen-Lineas', 'X-Tiempo-Llamada-Ms']`.
- [X] T022 [US3] Casos e2e en `backend/facturas-service/test/facturas.e2e-spec.ts`: con el detalle en `ok`, `x-origen-lineas: postgres` y `x-tiempo-llamada-ms` numérico; con el detalle cerrado, `x-origen-lineas: no-disponible`; segunda petición a 10248 → `x-origen-dato: redis` y `origenCabecera: redis`.
- [X] T023 [US3] En `frontend/src/componentes/DetalleFactura.tsx`: tres insignias en la cabecera del panel: "Cabecera" (`origenCabecera`, `msCabecera`), "Líneas" (`lineas.origen`, `lineas.ms`) o una insignia gris "Líneas · no disponibles", y "Llamada interna · N ms" (`llamada.ms`, gris neutro). Revisar `frontend/src/componentes/InsigniaOrigen.tsx` si hace falta una variante sin origen.

**Punto de control**: quickstart B3 y B9 (las tres insignias); suite de `detalle-cliente` en verde.

---

## Fase 6: Historia 4 — La salud muestra el estado de la comunicación (P2)

**Objetivo**: `/api/facturas/salud` informa del detalle y la franja lo muestra.

**Prueba independiente**: quickstart B8 y B11.

- [X] T024 [US4] Añadir a `backend/facturas-service/src/detalle-cliente/detalle-cliente.service.ts` el método `salud(): Promise<unknown>` que pide `${detalleUrl}/api/detalle-facturas/salud` (lanza si no es 2xx) y la propiedad `host` (`host:puerto` de `detalleUrl`, con `hostDeUrl` de `configuracion.ts`).
- [X] T025 [US4] En `backend/facturas-service/src/salud/salud.controller.ts`: añadir `detalle: { ok, ms, host }` a `RespuestaSalud`, comprobado con `medir(() => this.detalleCliente.salud())` en el mismo `Promise.all` (límite 1,5 s). La respuesta sigue siendo 200 aunque el detalle esté caído.
- [X] T026 [US4] Casos e2e en `backend/facturas-service/test/facturas.e2e-spec.ts` (bloque salud): con el servidor falso → `detalle.ok: true`, `ms` numérico, `host` sin credenciales; con el servidor cerrado → `detalle.ok: false`, `ms: null` y el resto de la salud igual.
- [X] T027 [P] [US4] En `frontend/src/tipos/facturas.ts`: `SaludFacturas` añade `detalle: EstadoConexion`.
- [X] T028 [US4] En `frontend/src/componentes/EstadoMaquinas.tsx`: tarjeta nueva "Facturas → Detalle" (rol "VM 1", dirección `sf.detalle.host`, detalle `N ms` o `sin respuesta`, verde/rojo según `sf.detalle.ok`, gris si `facturas-service` no responde); ajustar la rejilla de 5 a 6 tarjetas (`lg:grid-cols-6` o dos filas) y el comentario "Las 5 tarjetas". **Cambio posterior (a pedido del usuario)**: la tarjeta se fundió en Facturas como una línea "→ Detalle (interna) · N ms" con su propio punto; la franja vuelve a tener 5 tarjetas.

**Punto de control**: quickstart B8 y B11.

---

## Fase 7: Historia 5 — El detalle no depende de facturas (P3)

**Objetivo**: comprobar y dejar escrito que la dependencia es en un solo sentido.

**Prueba independiente**: quickstart B12, C8 y E.

- [X] T029 [P] [US5] En `backend/detalle-facturas-service/src/` cambiar los comentarios que dicen "no se llaman entre sí" / "el frontend junta" por "lo llama facturas-service; este servicio no llama a nadie" (sin tocar la lógica). Buscar con `grep -rn -i -E "llam|junta" backend/detalle-facturas-service/src`.
- [X] T030 [US5] Ejecutar las comprobaciones de quickstart E en el host (`grep -rn "fetch(" backend/facturas-service/src` → 2 resultados, los dos en `detalle-cliente.service.ts` (líneas y salud); `grep -rn -E "3001|/api/facturas|fetch\(" backend/detalle-facturas-service/src` → vacío; `grep -rn -E "192\.168|127\.0\.0\.1|localhost" backend/facturas-service/src` → vacío) y `cd backend/detalle-facturas-service; npm run build; npm test`. **Esta suite es la prueba automática de la historia 5** (principio IX): `detalle.e2e-spec.ts` levanta `detalle-facturas-service` solo, sin `facturas-service` ni ninguna variable que apunte a él, y responde 200 a `/api/detalle-facturas/10248` y a `/salud`. Añadir al principio de ese archivo un comentario que lo diga, y en `backend/detalle-facturas-service/test/configuracion.spec.ts` un caso que compruebe que el detalle arranca solo con sus 6 variables (`PORT`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`, `CACHE_TTL_SEGUNDOS`, `NOMBRE_ENTORNO`), sin ninguna que apunte a `facturas-service`.

---

## Fase 8: VM 1, documentación y pulido

**Propósito**: configuración de los dos modos de la VM 1 y todo lo que describía la regla anterior.

- [X] T031 [P] En `backend/docker-compose.yml`, servicio `facturas-service`: añadir `DETALLE_FACTURAS_URL: http://detalle-facturas-service:3002` y `DETALLE_TIMEOUT_MS: "2000"` a `environment`, `depends_on: [detalle-facturas-service]`, y cambiar el comentario de cabecera ("Los microservicios NO se llaman entre sí…") por la regla nueva.
- [X] T032 [P] En `backend/sin-docker/facturas-service.service`: añadir `Environment=DETALLE_FACTURAS_URL=http://127.0.0.1:3002` y `Environment=DETALLE_TIMEOUT_MS=2000` con un comentario; añadir `After=` y `Wants=detalle-facturas-service.service` (arranca después, pero no depende de él para vivir). Revisar `backend/sin-docker/CLAUDE.md` y `docs/guia-vm1-sin-docker.md` por si hay que nombrar la variable nueva y el paso de volver a ejecutar `instalar.sh` tras el `git pull`.
- [X] T033 [P] Actualizar `backend/CLAUDE.md`, `backend/facturas-service/CLAUDE.md` (nueva carpeta `detalle-cliente/`, variables nuevas, contrato de `/:id`, quitar "no se llaman entre sí" y "Jest" → Vitest) y `backend/detalle-facturas-service/CLAUDE.md` (lo llama facturas-service; su contrato no puede cambiar sin cambiar el de facturas).
- [X] T034 [P] Actualizar `frontend/CLAUDE.md` (una petición por factura; `VITE_API_DETALLE_URL` solo para la salud) y `.claude/skills/endpoint-cache-aside/SKILL.md` (quitar la prohibición de llamar al otro servicio; añadir la regla de la llamada controlada).
- [X] T035 [P] Actualizar `README.md` y `docs/arquitectura.md` (diagrama y "Reglas de comunicación": facturas → detalle por HTTP dentro de la VM 1, límite, degradación, un solo sentido).
- [X] T036 [P] Actualizar `docs/demostracion-desktop.md` y `docs/demostracion-servidor.md`: escenarios "se apaga detalle" (factura con aviso), "detalle colgado" (`kill -STOP`/`-CONT`), "se apaga facturas" (detalle sano), las comprobaciones con `grep`/`ss`/`tcpdump`/log de Nginx/`MONITOR` de quickstart C y E, y la frase de cierre.
- [X] T037 [P] Añadir una nota "Enmienda por 003-comunicacion-microservicios" en `specs/001-consulta-facturas/spec.md` y `specs/001-consulta-facturas/contracts/api-facturas.md` (`/:id` devuelve la factura completa) y en `specs/002-detalle-facturas/spec.md` y `specs/002-detalle-facturas/research.md` (la decisión 2 queda sustituida por research §1 de 003).
- [X] T038 En `.specify/memory/constitution.md`, marcar como ✅ en el informe de impacto los pendientes ya resueltos por T029–T037.
- [X] T039 Puertas de calidad: `npm run build`, `npm test` y `npm run lint` en `backend/facturas-service` y `backend/detalle-facturas-service`; `npm run build` en `frontend`. Todo sin errores.
- [X] T040 Validación en el host: escenarios B1–B12 de [quickstart.md](quickstart.md) con los dos servicios y el frontend en marcha (el usuario crea o completa `backend/facturas-service/.env` con `DETALLE_FACTURAS_URL`).
- [ ] T041 Validación en la VM 1 (la hace el usuario o Claude por SSH con su permiso): `git pull`, `compilar.sh`, `instalar.sh`, reinicio de servicios y escenarios C1–C9 (sin Docker) o D (con Docker) de [quickstart.md](quickstart.md); el usuario saca las capturas.
- [ ] T042 Actualizar el documento Word del sistema (`md del sistema/Explicación técnica, comandos y escenarios - lab microservicios.docx`, fuera del repositorio) con la regla nueva, los escenarios nuevos y las capturas de T041.

---

## Dependencias y orden de ejecución

| Fase | Depende de | Bloquea |
|---|---|---|
| 1. Preparación | — | — |
| 2. Base común (T002–T010) | — | Todas las historias |
| 3. US1 (T011–T017) | Fase 2 | US2, US3 (usan la factura completa) |
| 4. US2 (T018–T019) | US1 | — |
| 5. US3 (T020–T023) | US1 | — |
| 6. US4 (T024–T028) | Fase 2 | — (independiente de US1–US3) |
| 7. US5 (T029–T030) | US1 | — |
| 8. VM 1 y pulido (T031–T042) | US1–US5 para T039–T042; T031–T038 pueden empezar después de US1 | — |

Dentro de cada historia: pruebas e2e junto con el código del backend, después el frontend. Los archivos compartidos
(`facturas.e2e-spec.ts`, `DetalleFactura.tsx`, `detalle-cliente.service.ts`) se editan en orden, nunca en paralelo.

## Oportunidades de paralelo

- Fase 2: T003, T005, T006 y T007 a la vez (archivos distintos); luego T008 → T009 → T010.
- Después de la Fase 2: US4 (salud) puede ir en paralelo con US1, salvo `facturas.e2e-spec.ts` y `tipos/facturas.ts`.
- Fase 8: T031–T037 son todos archivos distintos y pueden ir a la vez.

### Ejemplo de paralelo (Fase 2)

```text
T003 configuracion.spec.ts        T005 linea-factura.dto.ts
T006 factura-completa.dto.ts      T007 servidor-detalle-falso.ts
```

## Estrategia de implementación

1. **MVP = Fases 1–3 (US1)**: la factura completa con la llamada interna. Ya cumple el enunciado ("se comunican").
2. **US2**: degradación. Es lo que responde "qué pasa si falla el otro"; conviene no presentar sin ella.
3. **US3 y US4**: hacen visible la comunicación (insignias, log, cabeceras, tarjeta de salud).
4. **US5 y Fase 8**: comprobaciones, VM 1 y documentación.

Según `CLAUDE.md`, al terminar cada fase se muestra la evidencia (punto de control) y se espera la confirmación del
usuario antes de seguir.

## Correspondencia con los documentos

| Requisito / criterio | Tareas |
|---|---|
| FR-001, FR-002 | T008, T011, T013 |
| FR-003, FR-014 | T029, T030 |
| FR-004 | T002, T008, T030–T032 |
| FR-005 | T011, T013 |
| FR-006 | T002, T008, T010, T018 |
| FR-007 | T008, T010, T018, T019 |
| FR-008 | T011, T021–T023 |
| FR-009 | T011, T013, T018 |
| FR-010 | T008, T020 |
| FR-011 | T024–T026 |
| FR-012 | T015, T016, T019 |
| FR-013 | T027, T028 |
| FR-015 | T018 |
| FR-016 | T013, T040 |
| SC-001–SC-007 | T040, T041 |

## Notas

- Sin dependencias nuevas: `fetch`, `AbortSignal.timeout` y `node:http` vienen con Node.js 24.
- Las contraseñas y los `.env` los escribe el usuario; Claude solo edita los `.env.example`.
- Commits en español, al final de cada fase o cuando el usuario lo pida.
