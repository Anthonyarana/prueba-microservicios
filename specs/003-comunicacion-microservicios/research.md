# Investigación (Fase 0): Comunicación entre los dos microservicios

Cada decisión resuelve una duda técnica del plan. Formato: Decisión / Razón / Alternativas descartadas.
Las decisiones comunes (versiones, carga de `.env`, Redis con degradación rápida, cache-aside) están en
[`001/research.md`](../001-consulta-facturas/research.md) y [`002/research.md`](../002-detalle-facturas/research.md)
y no cambian. Esta funcionalidad **sustituye** la decisión 2 de `002/research.md` ("el frontend junta los datos").

## 1. Quién llama a quién

- **Decisión**: `facturas-service` llama a `detalle-facturas-service`, y nunca al revés. La llamada se hace solo
  al pedir una factura (`GET /api/facturas/:id`) y en su `/salud`. El listado no llama a nadie.
- **Razón**: la factura completa es "cabecera + líneas", y la cabecera es de `facturas-service`, así que es él
  quien compone. Una sola dirección evita ciclos (A espera a B que espera a A) y deja una pregunta clara para la
  demostración: "si cae el detalle, facturas se degrada; si cae facturas, el detalle no se entera".
- **Alternativas descartadas**: que `detalle-facturas-service` pida la cabecera a facturas (invierte la
  dependencia sin ventaja); que los dos se llamen (ciclo); que el listado pida los totales al detalle (el listado
  dejaría de funcionar con el detalle caído y haría 20 llamadas por página).

## 2. Cómo se hace la llamada: `fetch` de Node.js con `AbortSignal.timeout`

- **Decisión**: un servicio nuevo `DetalleClienteService` (carpeta `src/detalle-cliente/`) que hace
  `fetch(`${DETALLE_FACTURAS_URL}/api/detalle-facturas/${id}`, { signal: AbortSignal.timeout(DETALLE_TIMEOUT_MS) })`.
  Node.js 24 trae `fetch` y `AbortSignal.timeout` sin librerías.
- **Razón**: cumple "sin librerías nuevas" (principio IX y X). `AbortSignal.timeout` cancela la petición de verdad
  al pasar el límite (no solo deja de esperarla), así que no quedan conexiones colgadas.
- **Alternativas descartadas**: `@nestjs/axios` / `axios` (librería nueva); `HttpModule` de Nest (trae axios);
  `node:http` a mano (más código para lo mismo); `Promise.race` con un temporizador (no cancela la petición).

## 3. Qué pasa cuando el detalle falla: degradación con motivo

- **Decisión**: `DetalleClienteService.obtenerLineas(id)` **nunca lanza**: devuelve un resultado "disponible" (con
  líneas, total, origen y tiempo del detalle) o "no disponible" con uno de estos motivos:

  | Situación | Cómo se detecta | Motivo |
  |---|---|---|
  | Servicio apagado, puerto cerrado, nombre que no resuelve | `fetch` lanza `TypeError` (`ECONNREFUSED`, `ENOTFOUND`…) | `inaccesible` |
  | Pasa el límite sin respuesta | el error se llama `TimeoutError` | `tiempo-agotado` |
  | Responde 404 | `status === 404` | `sin-lineas` |
  | Responde otro código que no es 2xx (500, 502…) | `!respuesta.ok` | `error` |
  | Responde 200 pero el JSON no tiene la forma esperada | validación mínima (`lineas` es lista, `totalLineas` es número) | `error` |

  `facturas-service` responde **200** con la cabecera y el bloque de líneas marcado como no disponible.
- **Razón**: es lo que pide la constitución (principio X: degradación, no fallo en cascada) y la spec (FR-007).
  Que el método no lance deja el flujo del servicio en tres líneas, fácil de explicar.
- **Alternativas descartadas**: responder 502/503 si falla el detalle (fallo en cascada: la cabecera se pierde
  aunque esté bien); reintentar automáticamente (duplica la espera con el detalle colgado; el usuario tiene
  "Reintentar"); cortacircuito (*circuit breaker*: demasiado para un trabajo académico; se menciona como mejora).

## 4. Orden: primero la cabecera, después las líneas (en cadena)

- **Decisión**: `FacturasService.obtener(id)` busca la cabecera (Redis o PostgreSQL); si no existe responde 404
  sin llamar; si existe, llama al detalle.
- **Razón**: no se gasta una llamada en facturas inexistentes (FR-005) y la secuencia se ve clara en `MONITOR`
  (`get fact:cab` y luego `get detfact:item`) y en `tcpdump` (Nginx → 3001 y después 3001 → 3002).
- **Alternativas descartadas**: pedir cabecera y líneas en paralelo (unos ms más rápido, pero llama al detalle
  también para facturas que no existen y la demostración pierde el orden visible).

## 5. Forma de la respuesta y cabeceras HTTP

- **Decisión**: `GET /api/facturas/:id` devuelve un objeto `FacturaCompletaDto` con `cabecera`, `lineas` (bloque
  disponible / no disponible), `origenCabecera`, `msCabecera` y `llamada` (ruta, código y ms). Cabeceras HTTP:
  - `X-Origen-Dato`: origen de la cabecera (como siempre, principio VI).
  - `X-Tiempo-Ms`: tiempo total de `facturas-service` (cabecera + llamada).
  - **Nuevas**: `X-Origen-Lineas` (`redis` | `postgres` | `no-disponible`) y `X-Tiempo-Llamada-Ms`.

  Las cuatro se exponen por CORS. Detalle completo en [contracts/api-facturas-completa.md](contracts/api-facturas-completa.md).
- **Razón**: el frontend necesita los datos de cada parte por separado (FR-008) y con `curl.exe -i` o en el log se
  ve todo sin abrir el navegador. El origen y el tiempo de las líneas se copian de las cabeceras `X-Origen-Dato` y
  `X-Tiempo-Ms` que ya envía `detalle-facturas-service`: su contrato no cambia (FR-014).
- **Alternativas descartadas**: devolver las dos respuestas tal cual una dentro de otra (el frontend tendría que
  saber de los dos servicios); poner los tiempos solo en cabeceras HTTP (el frontend ya lee el cuerpo y es más
  fácil de probar).

## 6. Caché: cada uno lo suyo, la respuesta completa no se guarda

- **Decisión**: `facturas-service` sigue guardando solo `fact:cab:{id}`; las líneas las guarda
  `detalle-facturas-service` en `detfact:item:{id}`. La factura completa no se cachea.
- **Razón**: principio V. Si se cacheara la respuesta completa, una respuesta "sin líneas" (detalle caído) quedaría
  60 s en Redis aunque el detalle volviera, y la llamada interna dejaría de verse en la demostración.
- **Alternativas descartadas**: cachear la respuesta completa con otra clave (problemas anteriores); que
  `facturas-service` lea `detfact:` directamente (prohibido: sería comunicarse por la caché del otro).

## 7. Configuración: `DETALLE_FACTURAS_URL` y `DETALLE_TIMEOUT_MS`

- **Decisión**: dos variables nuevas en `facturas-service`:
  - `DETALLE_FACTURAS_URL` (obligatoria): URL base del detalle, sin `/api`. Se valida que sea `http(s)://`.
  - `DETALLE_TIMEOUT_MS` (opcional, 2000 por defecto): límite de la llamada, entero positivo.

  Valores por entorno (ninguno en el código):

  | Entorno | Dónde se pone | Valor |
  |---|---|---|
  | Host (desarrollo) | `backend/facturas-service/.env` | `http://localhost:3002` |
  | VM 1 sin Docker | `backend/sin-docker/facturas-service.service` (`Environment=`) | `http://127.0.0.1:3002` |
  | VM 1 con Docker | `backend/docker-compose.yml` (`environment:`) | `http://detalle-facturas-service:3002` |

- **Razón**: principio VII. El valor cambia según el modo de la VM 1, por eso no va en `backend/.env` (compartido
  por los dos modos y los dos servicios) sino junto a cada forma de arrancar el servicio. Si falta,
  `facturas-service` no arranca y dice cuál falta (spec, caso límite).
- **Alternativas descartadas**: pasar por el gateway (`http://192.168.56.10/api/...`): la llamada saldría y
  volvería a entrar por Nginx, sumaría un salto, y la spec pide que no pase por el gateway (FR-004).

## 8. Log de cada llamada interna

- **Decisión**: `DetalleClienteService` escribe con el `Logger` de Nest una línea por llamada:
  `GET /api/detalle-facturas/10248 → 200 en 12 ms` o `GET /api/detalle-facturas/10248 → tiempo agotado (2000 ms)`.
  Nivel `log` si fue bien y `warn` si no.
- **Razón**: FR-010 y principio VI: es la prueba en `journalctl -u facturas-service` de que la llamada ocurrió. El
  número de factura no es un dato personal; nunca se escriben nombres ni el cuerpo de la respuesta (principio VIII).
- **Alternativas descartadas**: no registrar (la comunicación sería invisible); registrar el cuerpo (datos de
  clientes en el log).

## 9. Salud: `facturas-service` informa del detalle

- **Decisión**: `/api/facturas/salud` añade `detalle: { ok, ms, host }`, comprobando
  `${DETALLE_FACTURAS_URL}/api/detalle-facturas/salud` con el mismo límite de 1,5 s que Redis y PostgreSQL. La
  salud sigue respondiendo 200 aunque el detalle esté caído.
- **Razón**: FR-011 y FR-013. La franja muestra, dentro de la tarjeta Facturas, una línea "→ Detalle (interna)" con lo que ve `facturas-service`,
  distinta de la tarjeta del propio detalle (que el navegador consulta por Nginx). Así se distingue "el detalle está
  caído" de "facturas no llega al detalle".
- **Alternativas descartadas**: una ruta de salud nueva solo para la comunicación (más rutas que mostrar).

## 10. Cómo se ve la comunicación dentro de la VM 1

- **Decisión**: la guía de validación ([quickstart.md](quickstart.md)) incluye las comprobaciones por SSH:
  - `sudo tcpdump -i lo -n 'tcp port 3001 or tcp port 3002'`: aparece Nginx → 3001 y luego un puerto alto de
    `facturas-service` → 3002. Con el detalle apagado, el `[S]` hacia 3002 se contesta con `[R.]`.
  - `sudo ss -tnp | grep 3002`: una conexión del proceso de facturas a `127.0.0.1:3002`.
  - `journalctl -u facturas-service -f`: la línea de cada llamada (decisión 8).
  - Log de Nginx: una sola línea por factura.
  - `MONITOR` en Redis: `get fact:cab:…` y después `get detfact:item:…`.
- **Nota técnica**: el `fetch` de Node reutiliza la conexión unos 4 s (*keep-alive*), así que si se abren varias
  facturas seguidas el `[S]` hacia 3002 aparece solo en la primera; en `ss` la conexión se ve `ESTAB` esos
  segundos. En el modo Docker la llamada viaja por la red interna de Docker, no por `lo`: se usa
  `sudo tcpdump -i any -n 'tcp port 3002'`.
- **Razón**: SC-005 y SC-006: la comunicación tiene que poder enseñarse sin el navegador.

## 11. Pruebas

- **Decisión**:
  - Unitarias de `DetalleClienteService` contra un servidor HTTP real de prueba (`node:http` en un puerto libre):
    respuesta correcta, 404, 500, JSON mal formado, servidor que no responde (límite bajo, 200 ms) y puerto cerrado.
  - e2e de `facturas-service` con PostgreSQL y Redis simulados (como hoy) y el mismo servidor de prueba como
    detalle: factura completa, detalle caído (200 con cabecera), 404 sin llamada, 400 sin llamada, salud con y sin
    detalle.
  - `configuracion.spec.ts`: falta `DETALLE_FACTURAS_URL`, URL inválida, límite por defecto y límite inválido.
- **Razón**: un servidor real prueba de verdad el rechazo de conexión y el tiempo límite, que con un `fetch`
  simulado no se ven. `node:http` viene con Node: sin dependencias nuevas.
- **Alternativas descartadas**: simular `fetch` con `vi.stubGlobal` (no prueba `AbortSignal.timeout` ni el error
  real de conexión rechazada).

## 12. Frontend

- **Decisión**: `obtenerFactura(id)` en `api/facturas.ts` devuelve `FacturaCompleta`; `DetalleFactura.tsx` usa **un**
  `useQuery`; las insignias salen del cuerpo (Cabecera, Líneas o "Líneas · no disponibles", y "Llamada interna ·
  N ms"); el bloque de líneas muestra el aviso con el motivo en español y "Reintentar" (vuelve a pedir la factura
  completa). Se borra `obtenerLineas` de `api/detalle-facturas.ts` (queda solo `saludDetalle`). `EstadoMaquinas.tsx`
  añade a la tarjeta Facturas la línea "→ Detalle (interna) · N ms" (al principio fue una sexta tarjeta; se fundió
  en Facturas para conservar las 5 tarjetas).
- **Razón**: FR-012 y FR-013, y principio IV (el frontend no junta datos de los dos servicios).
- **Alternativas descartadas**: mantener las dos peticiones y además la llamada interna (el navegador seguiría
  juntando datos y la llamada interna no aportaría nada visible).
