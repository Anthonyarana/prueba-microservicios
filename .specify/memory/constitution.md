# Constitución de lab-microservicios (facturas de Northwind)

## Principios fundamentales

### I. Arquitectura fija de 4 máquinas

El sistema DEBE respetar esta topología, que no se cambia sin enmendar esta constitución:

| Máquina | IP (Host-Only) | Rol |
|---|---|---|
| Host Windows | 192.168.56.1 | Frontend React (Vite) |
| VM 1 `vm-backend` | 192.168.56.10 | Gateway Nginx + `facturas-service` (NestJS) en Docker |
| VM 2 `vm-redis` | 192.168.56.11 | Redis (caché) |
| VM 3 `vm-postgres` | 192.168.56.12 | PostgreSQL con la base `northwind` |

- Flujo único: frontend → gateway → `facturas-service` → Redis y, si falta el dato, PostgreSQL.
- Habrá 1 microservicio (máximo 2) y sin llamadas entre microservicios.
- Cada carpeta del repositorio pertenece a una máquina (`frontend/`, `backend/`, `redis/`, `postgres/`);
  `docker-host/` y `scripts/` son solo del host.

**Razón:** el objetivo académico es demostrar la comunicación entre estas 4 máquinas.

### II. Entrega por fases: primero el host, después las VMs

- El **Entregable 1** DEBE quedar completo y probado en el host: `frontend/` con `npm run dev`,
  `docker-host/` (Redis y PostgreSQL/Northwind en Docker Desktop) y `backend/facturas-service` con
  `npm run start:dev`. En esta fase no se trabaja sobre las VMs.
- La **fase VMs** es una entrega posterior: se despliega el mismo código por GitHub y solo cambian las
  variables de entorno (`DATABASE_URL`, `REDIS_URL`, `VITE_API_URL`, `NOMBRE_ENTORNO`, `CORS_ORIGIN`).
- Ningún cambio de fase PUEDE requerir modificar código fuente.

**Razón:** se valida todo en un entorno controlado antes de sumar la complejidad de red y firewall.

### III. Microservicio de solo lectura con SQL explícito

- `facturas-service` SOLO ejecuta `SELECT` sobre `orders`, `order_details`, `customers` y `products`,
  con el usuario `nw_lector`, que no tiene permisos de escritura.
- Todo SQL vive en `facturas.repository.ts`, es explícito y parametrizado (`$1`, `$2`…) con `pg`.
  PROHIBIDO concatenar texto del usuario en SQL. PROHIBIDO usar ORM.
- No se crean, modifican ni borran tablas ni datos de Northwind.

**Razón:** el docente pide ver el `SELECT`, y el mínimo privilegio protege los datos.

### IV. El frontend solo habla con la API

- El frontend NO DEBE conectarse a Redis ni a PostgreSQL; todo acceso pasa por un único cliente HTTP
  (`src/api/cliente.ts`) cuya URL base viene de `VITE_API_URL`.
- Sus tipos DEBEN coincidir con los DTO del servicio.

**Razón:** separa capas y permite cambiar de fase cambiando solo una variable.

### V. Caché cache-aside con degradación segura

- Redis es solo caché: claves con prefijo `fact:` y SIEMPRE con TTL (`CACHE_TTL_SEGUNDOS`).
- La lógica de caché vive solo en `cache.service.ts`. Con un hit se responde desde Redis; con un miss se
  consulta PostgreSQL y se guarda el resultado.
- Si Redis falla, el servicio DEBE responder desde PostgreSQL con una advertencia en el log, nunca con
  un error 500 por culpa de Redis.
- No se cachean resultados vacíos ni 404. Prohibidos `FLUSHALL`, `FLUSHDB`, `KEYS *` y `CONFIG SET`
  en el código.

**Razón:** la caché acelera la demostración, pero el servicio no puede depender de ella.

### VI. Observabilidad para la demostración

- Toda respuesta de datos DEBE incluir las cabeceras `X-Origen-Dato` (`redis` | `postgres`) y
  `X-Tiempo-Ms`, expuestas por CORS.
- El servicio DEBE exponer `GET /api/facturas/salud` con el entorno y el estado y latencia de Redis
  y PostgreSQL. Esa ruta no puede quedar tapada por `/api/facturas/:id`.
- El frontend DEBE mostrar el origen del dato, el tiempo y una franja con el estado de cada máquina.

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

- TypeScript estricto en frontend y backend. El backend se organiza en
  controlador → servicio → repositorio, con DTO validados con `class-validator`.
- Cada historia de usuario tiene pruebas que la demuestran: Jest en el backend y criterios verificables
  en el frontend.
- Sin login, sin Kubernetes y sin librerías no pedidas. Stack cerrado: NestJS, `pg`, `ioredis`,
  `class-validator` y Jest en el backend; React, Vite, TanStack Query y Tailwind CSS en el frontend.

**Razón:** es un trabajo académico; cuanto menos haya, mejor se explica y se defiende.

## Restricciones técnicas y de seguridad

- Contrato de la API: `GET /api/facturas?pagina&tamano&buscar` (página ≥ 1, tamaño entre 1 y 100,
  20 por defecto, orden `order_date DESC, order_id DESC`), `GET /api/facturas/:id` (entero positivo;
  404 si no existe) y `GET /api/facturas/salud`. Los parámetros inválidos devuelven 400.
- Claves de Redis: `fact:lista:p{pagina}:t{tamano}:q{buscar}` y `fact:item:{id}`.
- El total de una factura es `SUM(unit_price * quantity * (1 - discount))` redondeado a 2 decimales;
  el flete se muestra aparte.
- En el host, los puertos de Docker se publican solo en `127.0.0.1`. En las VMs, Redis y PostgreSQL
  solo aceptan conexiones de la VM 1.
- Los comandos destructivos (`docker compose down -v`, `DROP`, `FLUSHALL`, `rm -rf`, `docker system prune`)
  y los cambios en `pg_hba.conf`, `redis.conf` o ufw requieren confirmación explícita del usuario.

## Flujo de trabajo y puertas de calidad

- Se sigue `PLAN.md` un paso a la vez. Al terminar cada paso se muestra la evidencia de "Terminado cuando"
  y se espera la confirmación del usuario antes de seguir.
- Flujo de Spec Kit: constitución → specify → clarify → plan → tasks → analyze → implement.
- Puerta del backend: `npm run build` y `npm test` sin errores en `backend/facturas-service`.
  Puerta del frontend: `npm run build` sin errores en `frontend/`.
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

**Versión**: 1.0.0 | **Ratificada**: 2026-12-11 | **Última enmienda**: 2026-12-11
