<!--
Informe de impacto de la sincronización (Sync Impact Report)
- Versión: 1.0.0 → 2.0.0 (MAJOR: se redefinen los principios I, III, IV, V, VI y IX y se agrega el X)
- Principios modificados:
  - I. Arquitectura fija de 4 máquinas: la VM 1 aloja 2 microservicios (`facturas-service` y
    `detalle-facturas-service`) detrás del gateway, en Docker o en el modo sin Docker (`backend/sin-docker/`).
  - II. Entrega por fases: variables `VITE_API_FACTURAS_URL` y `VITE_API_DETALLE_URL` en lugar de `VITE_API_URL`.
  - III. Microservicio de solo lectura → "Microservicios de solo lectura": tablas de cada servicio.
  - IV. El frontend solo habla con la API: un cliente con una URL base por microservicio.
  - V. Caché cache-aside: prefijo `fact:` y `detfact:`.
  - VI. Observabilidad: `/salud` en los dos servicios.
  - IX. Simplicidad: Vitest + supertest (en lugar de Jest) y oxlint, como en el código actual.
- Principio agregado: X. Sin llamadas entre microservicios.
- Secciones modificadas: "Restricciones técnicas y de seguridad" (contratos de los 2 servicios y claves de Redis)
  y "Flujo de trabajo y puertas de calidad" (puertas de los 2 servicios).
- Plantillas revisadas:
  - ✅ .specify/templates/plan-template.md (la "Revisión de la constitución" se rellena por funcionalidad)
  - ✅ .specify/templates/spec-template.md (sin cambios)
  - ✅ .specify/templates/tasks-template.md (sin cambios)
- Documentos que siguen esta versión:
  - ✅ specs/001-consulta-facturas/ (enmendado: `facturas-service` da listado y cabecera)
  - ✅ specs/002-detalle-facturas/ (nuevo: `detalle-facturas-service`)
- Pendientes: ninguno.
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
  variables de entorno (`DATABASE_URL`, `REDIS_URL`, `NOMBRE_ENTORNO`, `CORS_ORIGIN`, `VITE_API_FACTURAS_URL`,
  `VITE_API_DETALLE_URL`).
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
  (`src/api/cliente.ts`) con una URL base por microservicio: `VITE_API_FACTURAS_URL` y `VITE_API_DETALLE_URL`.
- Sus tipos DEBEN coincidir con los DTO de cada servicio.

**Razón:** separa capas y permite cambiar de fase cambiando solo variables.

### V. Caché cache-aside con degradación segura

- Redis es solo caché. Cada servicio usa su prefijo (`fact:` en `facturas-service`, `detfact:` en
  `detalle-facturas-service`) y SIEMPRE con TTL (`CACHE_TTL_SEGUNDOS`).
- La lógica de caché vive solo en el `cache.service.ts` de cada servicio. Con un hit se responde desde Redis;
  con un miss se consulta PostgreSQL y se guarda el resultado.
- Si Redis falla, el servicio DEBE responder desde PostgreSQL con una advertencia en el log, nunca con
  un error 500 por culpa de Redis.
- No se cachean resultados vacíos ni 404. Prohibidos `FLUSHALL`, `FLUSHDB`, `KEYS *` y `CONFIG SET`
  en el código.

**Razón:** la caché acelera la demostración, pero el servicio no puede depender de ella.

### VI. Observabilidad para la demostración

- Toda respuesta de datos DEBE incluir las cabeceras `X-Origen-Dato` (`redis` | `postgres`) y
  `X-Tiempo-Ms`, expuestas por CORS.
- Cada servicio DEBE exponer su salud (`GET /api/facturas/salud` y `GET /api/detalle-facturas/salud`) con el
  entorno y el estado y latencia de Redis y PostgreSQL. Esa ruta no puede quedar tapada por `/:id`.
- El frontend DEBE mostrar el origen del dato y el tiempo de cada petición (en el detalle, uno para la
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

### X. Sin llamadas entre microservicios

- Un microservicio NUNCA llama a otro (ni por HTTP ni leyendo su caché). Cada uno consulta solo sus tablas.
- El frontend pide la cabecera a `facturas-service` y las líneas a `detalle-facturas-service` a la vez y las
  junta en pantalla. Si uno falla, lo que dio el otro se sigue mostrando.

**Razón:** lo exige el enunciado del docente, y así cada servicio se despliega y falla por separado.

## Restricciones técnicas y de seguridad

- Contrato de `facturas-service`: `GET /api/facturas?pagina&tamano&buscar` (página ≥ 1, tamaño entre 1 y 100,
  20 por defecto, orden `order_date DESC, order_id DESC`), `GET /api/facturas/:id` (solo la cabecera; entero
  positivo; 404 si no existe) y `GET /api/facturas/salud`.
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
  de `specs/` por funcionalidad: `001-consulta-facturas` (frontend + `facturas-service`) y
  `002-detalle-facturas` (`detalle-facturas-service`).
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

**Versión**: 2.0.0 | **Ratificada**: 2026-12-11 | **Última enmienda**: 2026-12-15
