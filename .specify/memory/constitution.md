<!--
Informe de impacto de la sincronización (Sync Impact Report)
- Versión: 2.0.0 → 3.0.0 (MAJOR: se redefine el principio X y cambia el contrato de GET /api/facturas/:id)
- Motivo: el docente confirmó que los 2 microservicios DEBEN comunicarse entre sí
  (docs/enunciado-docente.md corregido el 2026-12-15).
- Principios modificados:
  - X. Sin llamadas entre microservicios → X. Comunicación controlada entre microservicios.
  - I. Arquitectura fija de 4 máquinas: el flujo incluye la llamada interna facturas-service →
    detalle-facturas-service dentro de la VM 1.
  - II. Entrega por fases: nueva variable DETALLE_FACTURAS_URL (y su tiempo límite).
  - IV. El frontend solo habla con la API: la factura completa se pide a facturas-service;
    VITE_API_DETALLE_URL queda para la salud de detalle-facturas-service.
  - V. Caché cache-aside: un servicio no lee ni escribe las claves del otro; facturas-service no
    guarda en su caché las líneas recibidas.
  - VI. Observabilidad: origen y tiempo de las líneas en la respuesta completa, log de cada llamada
    interna y estado de detalle-facturas-service en la salud de facturas-service.
- Secciones modificadas: "Restricciones técnicas y de seguridad" (contrato de GET /api/facturas/:id y
  llamada interna) y "Flujo de trabajo y puertas de calidad" (specs/003-comunicacion-microservicios).
- Plantillas revisadas:
  - ✅ .specify/templates/plan-template.md (la "Revisión de la constitución" se rellena por funcionalidad)
  - ✅ .specify/templates/spec-template.md (sin cambios)
  - ✅ .specify/templates/tasks-template.md (sin cambios)
- Pendientes (siguen describiendo la regla anterior) — estado tras implementar 003:
  - ✅ CLAUDE.md raíz (regla 11, presentación, flujo y variables)
  - ✅ Los CLAUDE.md de backend/, backend/sin-docker/, de cada servicio y de frontend/ (003, T032–T034)
  - ✅ .claude/skills/endpoint-cache-aside/SKILL.md, README.md y docs/arquitectura.md (003, T034–T035)
  - ✅ docs/demostracion-desktop.md y docs/demostracion-servidor.md (003, T036) y docs/guia-vm1-sin-docker.md
  - ✅ specs/001-consulta-facturas y specs/002-detalle-facturas: notas de enmienda que remiten a
    specs/003-comunicacion-microservicios (003, T037)
  - ✅ Código de facturas-service y del frontend, backend/.env.example, docker-compose.yml y la unidad
    systemd de facturas-service (003, T001–T032)
  - ⚠ Documento Word del sistema (fuera del repositorio): se actualiza con las capturas de la VM 1 (003, T042)
-->

# Constitución de lab-microservicios (facturas de Northwind)

## Principios fundamentales

### I. Arquitectura fija de 4 máquinas

El sistema DEBE respetar esta topología, que no se cambia sin enmendar esta constitución:

| Máquina | IP (Host-Only) | Rol |
|---|---|---|
| Host Windows | 192.168.56.1 | Frontend React (Vite) |
| VM 1 `vm-backend` | 192.168.56.10 | Gateway Nginx + `facturas-service` + `detalle-facturas-service` (NestJS) |
| VM 2 `vm-redis` | 192.168.56.11 | Redis (caché) |
| VM 3 `vm-postgres` | 192.168.56.12 | PostgreSQL con la base `northwind` |

- Hay exactamente **2 microservicios**:
  - `facturas-service` (`/api/facturas`): tabla `orders`, listado y cabecera de la factura.
  - `detalle-facturas-service` (`/api/detalle-facturas`): tabla `order_details`, líneas y total de la factura.
- Flujo: frontend → gateway Nginx (VM 1:80) → microservicio según la ruta → Redis (VM 2) y, si falta el dato,
  PostgreSQL (VM 3) → respuesta por el mismo camino.
- Para la factura completa, `facturas-service` además llama a `detalle-facturas-service` dentro de la VM 1
  (principio X), y este hace su propio recorrido por Redis y PostgreSQL.
- En la VM 1 los microservicios corren en Docker (`backend/docker-compose.yml`) o, en el modo de comparación
  sin Docker, como procesos systemd con Nginx instalado (`backend/sin-docker/`). El código es el mismo en los
  dos modos.
- Cada carpeta del repositorio pertenece a una máquina (`frontend/`, `backend/`, `redis/`, `postgres/`);
  `docker-host/` y `scripts/` son solo del host.

**Razón:** el objetivo académico es demostrar la comunicación entre estas 4 máquinas.

### II. Entrega por fases: primero el host, después las VMs

- El **Entregable 1** DEBE quedar completo y probado en el host: `frontend/` con `npm run dev`,
  `docker-host/` (Redis y PostgreSQL/Northwind en Docker Desktop) y los dos microservicios con
  `npm run start:dev` (`facturas-service` en el puerto 3001 y `detalle-facturas-service` en el 3002).
- La **fase VMs** es una entrega posterior: se despliega el mismo código por GitHub y solo cambian las
  variables de entorno (`DATABASE_URL`, `REDIS_URL`, `NOMBRE_ENTORNO`, `CORS_ORIGIN`, `DETALLE_FACTURAS_URL`,
  `VITE_API_FACTURAS_URL`, `VITE_API_DETALLE_URL`).
- Ningún cambio de fase PUEDE requerir modificar código fuente.

**Razón:** se valida todo en un entorno controlado antes de sumar la complejidad de red y firewall.

### III. Microservicios de solo lectura con SQL explícito

- Los dos microservicios usan el usuario `nw_lector`, que no tiene permisos de escritura, y SOLO ejecutan `SELECT`:
  - `facturas-service`: `orders` y `customers`, y `order_details` solo para calcular el total de cada factura
    en el listado.
  - `detalle-facturas-service`: `order_details` y `products`.
- Todo el SQL de cada servicio vive en su repositorio (`facturas.repository.ts` y `detalle.repository.ts`), es
  explícito y parametrizado (`$1`, `$2`…) con `pg`. PROHIBIDO concatenar texto del usuario en SQL. PROHIBIDO
  usar ORM.
- No se crean, modifican ni borran tablas ni datos de Northwind.

**Razón:** el docente pide ver el `SELECT`, y el mínimo privilegio protege los datos.

### IV. El frontend solo habla con la API

- El frontend NO DEBE conectarse a Redis ni a PostgreSQL. Todo acceso pasa por un único cliente HTTP
  (`src/api/cliente.ts`) con una URL base por microservicio: `VITE_API_FACTURAS_URL` (listado y factura
  completa) y `VITE_API_DETALLE_URL` (salud de `detalle-facturas-service` en la franja de estado).
- El frontend pide la factura completa a `facturas-service` en una sola petición; no junta datos de los dos
  servicios por su cuenta.
- Sus tipos DEBEN coincidir con los DTO de cada servicio.

**Razón:** separa capas y permite cambiar de fase cambiando solo variables.

### V. Caché cache-aside con degradación segura

- Redis es solo caché. Cada servicio usa su prefijo (`fact:` en `facturas-service`, `detfact:` en
  `detalle-facturas-service`) y SIEMPRE con TTL (`CACHE_TTL_SEGUNDOS`).
- La lógica de caché vive solo en el `cache.service.ts` de cada servicio. Con un hit se responde desde Redis;
  con un miss se consulta PostgreSQL y se guarda el resultado.
- Si Redis falla, el servicio DEBE responder desde PostgreSQL con una advertencia en el log, nunca con
  un error 500 por culpa de Redis.
- Un servicio NUNCA lee ni escribe las claves del otro. `facturas-service` guarda en caché solo la cabecera
  (`fact:cab:{id}`); las líneas las cachea `detalle-facturas-service` (`detfact:item:{id}`), y la respuesta
  completa no se cachea, para que una respuesta sin líneas no quede guardada.
- No se cachean resultados vacíos ni 404. Prohibidos `FLUSHALL`, `FLUSHDB`, `KEYS *` y `CONFIG SET`
  en el código.

**Razón:** la caché acelera la demostración, pero el servicio no puede depender de ella.

### VI. Observabilidad para la demostración

- Toda respuesta de datos DEBE incluir las cabeceras `X-Origen-Dato` (`redis` | `postgres`) y
  `X-Tiempo-Ms`, expuestas por CORS.
- Cada servicio DEBE exponer su salud (`GET /api/facturas/salud` y `GET /api/detalle-facturas/salud`) con el
  entorno y el estado y latencia de Redis y PostgreSQL. Esa ruta no puede quedar tapada por `/:id`.
- La respuesta de la factura completa DEBE indicar también el origen y el tiempo de las líneas, tal como
  los informó `detalle-facturas-service`, o que las líneas no están disponibles.
- `facturas-service` DEBE registrar en su log cada llamada a `detalle-facturas-service` (ruta, código de
  respuesta y milisegundos, sin datos de clientes), y su `/salud` DEBE incluir el estado de
  `detalle-facturas-service`.
- El frontend DEBE mostrar el origen del dato y el tiempo de cada parte (en el detalle, uno para la
  cabecera y otro para las líneas) y una franja con el estado de cada máquina y de cada servicio.

**Razón:** permite ver en vivo cómo viaja cada consulta entre las máquinas.

### VII. Configuración por variables de entorno y secretos fuera de Git

- IPs, puertos, URLs y contraseñas NUNCA se escriben en el código: se leen de variables de entorno
  validadas al arrancar. Si falta una, el servicio no arranca y dice cuál falta.
- `.env`, `.env.local` y `docker-host/init/01-northwind.sql` no se suben a Git; `.env.example` sí.
- Las contraseñas las escribe el usuario en el `.env`; no se piden por chat.

**Razón:** el mismo código sirve en el host y en las VMs, y no se filtran secretos.

### VIII. Privacidad de datos (LOPDP)

- No se registran en logs ni en la consola del navegador nombres, direcciones u otros datos de clientes.
- Tampoco se registran claves de caché ni parámetros que contengan el texto buscado por el usuario.
- No se guardan datos sensibles en Redis.

**Razón:** cumplimiento de la Ley Orgánica de Protección de Datos Personales.

### IX. Simplicidad y calidad verificable

- TypeScript estricto en frontend y backend. Cada servicio se organiza en
  controlador → servicio → repositorio, con DTO validados con `class-validator`.
- Cada historia de usuario tiene pruebas que la demuestran: Vitest + `supertest` en el backend (con Redis y
  PostgreSQL simulados) y criterios verificables en el frontend.
- Sin login, sin Kubernetes y sin librerías no pedidas. Stack cerrado: NestJS, `pg`, `ioredis`,
  `class-validator`, Vitest y oxlint en el backend; React, Vite, TanStack Query y Tailwind CSS en el frontend.

**Razón:** es un trabajo académico; cuanto menos haya, mejor se explica y se defiende.

### X. Comunicación controlada entre microservicios

- `facturas-service` DEBE obtener las líneas de una factura llamando por HTTP a `detalle-facturas-service`
  (`GET /api/detalle-facturas/:id`) y devolver al frontend la factura completa: su cabecera más esas líneas.
- La dependencia es en **un solo sentido**: `detalle-facturas-service` NUNCA llama a `facturas-service`.
  Prohibidas las llamadas circulares.
- La llamada es interna a la VM 1 (`127.0.0.1` en el modo sin Docker, el nombre del servicio en Docker) y no
  pasa por Nginx. Su dirección llega por la variable `DETALLE_FACTURAS_URL`; nunca se escribe en el código.
- La llamada DEBE tener tiempo límite (2 s por defecto, configurable por variable de entorno). Si
  `detalle-facturas-service` está caído, responde con error o tarda más que ese límite, `facturas-service`
  DEBE responder igual con la cabecera e indicar que las líneas no están disponibles (degradación), nunca
  con un error por culpa del otro servicio (fallo en cascada).
- Cada servicio sigue leyendo solo sus tablas y su prefijo de Redis: la comunicación es solo por HTTP, nunca
  leyendo la base ni la caché del otro.
- Se usa el `fetch` de Node.js; no se agregan librerías para la llamada.

**Razón:** lo exige el enunciado del docente, y permite demostrar qué le pasa a un microservicio cuando el
otro falla, con la dependencia acotada para que un fallo no tumbe a los dos.

## Restricciones técnicas y de seguridad

- Contrato de `facturas-service`: `GET /api/facturas?pagina&tamano&buscar` (página ≥ 1, tamaño entre 1 y 100,
  20 por defecto, orden `order_date DESC, order_id DESC`), `GET /api/facturas/:id` (factura completa:
  cabecera y líneas obtenidas de `detalle-facturas-service`, o la cabecera con el aviso de líneas no
  disponibles; entero positivo; 404 si la factura no existe) y `GET /api/facturas/salud`.
- Llamada interna: `facturas-service` → `DETALLE_FACTURAS_URL` + `/api/detalle-facturas/:id`, con tiempo
  límite. El puerto 3002 sigue sin abrirse hacia fuera; la llamada viaja por `127.0.0.1` o por la red
  interna de Docker.
- Contrato de `detalle-facturas-service`: `GET /api/detalle-facturas/:id` (líneas y `totalLineas`; entero
  positivo; 404 si no tiene líneas) y `GET /api/detalle-facturas/salud`.
- Los parámetros inválidos devuelven 400 en los dos servicios.
- Claves de Redis: `fact:lista:p{pagina}:t{tamano}:q{buscar}`, `fact:cab:{id}` y `detfact:item:{id}`.
- El total de una factura es `SUM(unit_price * quantity * (1 - discount))` redondeado a 2 decimales;
  el flete se muestra aparte.
- En el host, los puertos de Docker se publican solo en `127.0.0.1`. En las VMs, Redis y PostgreSQL
  solo aceptan conexiones de la VM 1, y los puertos 3001 y 3002 no se abren hacia fuera (solo 22 y 80).
- Los comandos destructivos (`docker compose down -v`, `DROP`, `FLUSHALL`, `rm -rf`, `docker system prune`)
  y los cambios en `pg_hba.conf`, `redis.conf` o ufw requieren confirmación explícita del usuario.

## Flujo de trabajo y puertas de calidad

- Se sigue `PLAN.md` un paso a la vez. Al terminar cada paso se muestra la evidencia de "Terminado cuando"
  y se espera la confirmación del usuario antes de seguir.
- Flujo de Spec Kit: constitución → specify → clarify → plan → tasks → analyze → implement. Hay una carpeta
  de `specs/` por funcionalidad: `001-consulta-facturas` (frontend + `facturas-service`),
  `002-detalle-facturas` (`detalle-facturas-service`) y `003-comunicacion-microservicios` (llamada de
  `facturas-service` a `detalle-facturas-service`).
- Puerta del backend: `npm run build` y `npm test` sin errores en `backend/facturas-service` y en
  `backend/detalle-facturas-service`. Puerta del frontend: `npm run build` sin errores en `frontend/`.
- Si falta una herramienta (Node.js, Docker, Git), no se instala de forma automática: se dan
  las instrucciones al usuario.
- Documentación, comentarios, mensajes y commits en español.

## Gobierno

- Esta constitución prevalece sobre cualquier otra práctica del proyecto. `CLAUDE.md` y los `CLAUDE.md`
  de cada carpeta son la guía operativa y DEBEN ser coherentes con ella.
- Una enmienda requiere: proponer el cambio, que el usuario lo apruebe, actualizar este archivo con su
  informe de impacto y revisar si cambian spec, plan o tareas.
- Versionado semántico: MAJOR si se elimina o redefine un principio, MINOR si se agrega un principio
  o una sección, PATCH si se aclara la redacción.
- `/speckit-analyze` y cada revisión verifican el cumplimiento. Toda complejidad adicional se justifica
  en el plan.

**Versión**: 3.0.0 | **Ratificada**: 2026-12-11 | **Última enmienda**: 2026-12-15
