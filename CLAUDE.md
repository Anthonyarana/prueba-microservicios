# Laboratorio: facturas de Northwind en host + 3 máquinas virtuales

Lee este archivo completo antes de cualquier tarea. Cada carpeta importante tiene su propio
`CLAUDE.md` con reglas específicas: léelo antes de crear o modificar archivos en esa carpeta.
El plan de trabajo paso a paso está en `PLAN.md`.

## Qué es este proyecto

Trabajo académico: **dos microservicios** hacen `SELECT` sobre la base de ejemplo **Northwind** en PostgreSQL,
con caché en Redis, y un frontend muestra el resultado en una tabla:

- `facturas-service` → tabla `orders` (facturas): listado y cabecera.
- `detalle-facturas-service` → tabla `order_details` (detalle de factura): líneas y total.

Los microservicios **se comunican entre sí** (lo pide el enunciado): `facturas-service` llama por HTTP a
`detalle-facturas-service` dentro de la VM 1 para obtener las líneas y devuelve la factura completa. La
dependencia es en un solo sentido, con tiempo límite, y si el detalle falla se responde igual con la cabecera
(principio X de la constitución). Se debe demostrar cómo se comunican 4 máquinas:

| Máquina | Rol | IP (red Host-Only de VirtualBox) | Puertos |
|---|---|---|---|
| Host (Windows) | Frontend React (Vite) + desarrollo con Claude Code | 192.168.56.1 | 5173 (dev) |
| VM 1 `vm-backend` | Gateway Nginx + `facturas-service` + `detalle-facturas-service` (NestJS) en Docker | 192.168.56.10 | 80 (gateway), 22 |
| VM 2 `vm-redis` | Redis (caché) | 192.168.56.11 | 6379 (solo desde VM 1), 22 |
| VM 3 `vm-postgres` | PostgreSQL con la base `northwind` | 192.168.56.12 | 5432 (solo desde VM 1), 22 |

Flujo: Frontend (host) → Gateway Nginx (VM 1:80) → `facturas-service` (`/api/facturas`) o
`detalle-facturas-service` (`/api/detalle-facturas`) en la VM 1 → Redis (VM 2) y, si no está el dato,
PostgreSQL (VM 3) → respuesta por el mismo camino. Para la factura completa, `facturas-service` llama además a
`detalle-facturas-service` (`DETALLE_FACTURAS_URL`, sin pasar por Nginx).

Detalle: `docs/arquitectura.md`. Enunciado: `docs/enunciado-docente.md`.

## Dos entornos, el mismo código

| Entorno | Dónde corre PostgreSQL y Redis | Dónde corren los microservicios | URLs que usa el frontend |
|---|---|---|---|
| **Desarrollo (fase host)** | Contenedores en Docker Desktop del host (`docker-host/`) | En el host con `npm run start:dev` (3001 y 3002) | `http://localhost:3001/api` y `http://localhost:3002/api` |
| **Laboratorio (fase VMs)** | VM 2 y VM 3 (instalados con sus scripts) | VM 1 en Docker detrás de Nginx | `http://192.168.56.10/api` (las dos) |

Solo cambian las variables de entorno (`DATABASE_URL`, `REDIS_URL`, `DETALLE_FACTURAS_URL`,
`VITE_API_FACTURAS_URL`, `VITE_API_DETALLE_URL`). **Nunca** escribas
IPs, puertos o contraseñas dentro del código.

## Entorno de desarrollo

- Host: **Windows**, terminal **PowerShell**. Claude Code se ejecuta desde la raíz del proyecto.
- Usa siempre **rutas relativas a la raíz** (por ejemplo `backend/facturas-service/src/main.ts`).
  No inventes rutas absolutas; si necesitas una, ejecuta `Get-Location`.
- Las VMs se administran por SSH (o por el MCP de SSH si está configurado): `.10`, `.11`, `.12`.
- Nunca ejecutes comandos destructivos (borrar datos o volúmenes, `DROP`, `FLUSHALL`, `rm -rf`,
  reinstalar paquetes) sin pedir confirmación explícita.

## Estructura: una carpeta por máquina

```
CLAUDE.md                    ← este archivo (reglas globales)
PLAN.md                      ← plan paso a paso para Claude Code
docs/                        ← arquitectura, prompts de Spec Kit, enunciado
frontend/                    ← HOST: React + Vite + TypeScript
docker-host/                 ← HOST: Docker Desktop con Redis + PostgreSQL/Northwind para probar
backend/                     ← VM 1: docker-compose, nginx.conf, .env.example, setup-docker.sh
backend/facturas-service/    ← VM 1: microservicio 1, NestJS de solo lectura (orders: listado y cabecera)
backend/detalle-facturas-service/ ← VM 1: microservicio 2, NestJS de solo lectura (order_details: líneas)
redis/                       ← VM 2: setup-redis.sh + IP fija
postgres/                    ← VM 3: setup-postgres.sh (PostgreSQL + Northwind + nw_lector) + IP fija
scripts/                     ← HOST: verificar.ps1 (comprueba la red entre las 4 máquinas)
.claude/skills/              ← skills del proyecto
.specify/ y specs/           ← generados por Spec Kit
```

El repositorio se sube a **GitHub**. Cada VM hace `git clone` y usa **solo su carpeta**
(`backend/`, `redis/` o `postgres/`). Nunca se suben `.env` ni `docker-host/init/01-northwind.sql`.

## Reglas globales

1. **Idioma**: comentarios, mensajes al usuario, documentación y commits en **español**.
2. **TypeScript estricto** en frontend y backend.
3. **Solo lectura**: los microservicios únicamente hacen `SELECT` sobre Northwind con un usuario de solo
   lectura (`nw_lector`). No se crean, modifican ni borran tablas ni datos de Northwind.
4. **SQL explícito y parametrizado** (`pg`, consultas con `$1`, `$2`…). Nada de concatenar texto del usuario en SQL.
5. **El frontend nunca se conecta a Redis ni a PostgreSQL.** Solo habla con la API.
6. **Redis**: cada microservicio usa su prefijo (`fact:` en `facturas-service`, `detfact:` en
   `detalle-facturas-service`), siempre con TTL. Si Redis falla, el servicio responde desde PostgreSQL.
7. **Configuración por variables de entorno**. `.env` nunca se sube a Git; sí `.env.example`.
8. **Demostración**: toda respuesta de datos incluye las cabeceras `X-Origen-Dato` (`redis` | `postgres`)
   y `X-Tiempo-Ms`; cada servicio expone su `/salud` (`GET /api/facturas/salud` y
   `GET /api/detalle-facturas/salud`) con el estado de Redis y PostgreSQL.
11. **Comunicación controlada entre microservicios**: `facturas-service` → `detalle-facturas-service` por HTTP,
   nunca al revés; dirección por variable de entorno, tiempo límite y degradación si el otro falla. Cada uno
   lee solo sus tablas y su prefijo de Redis.
9. **Datos personales (LOPDP)**: no registrar en logs nombres, direcciones ni datos de clientes.
10. **Simplicidad**: trabajo académico. Sin login, sin Kubernetes, sin librerías no pedidas. Si dudas, pregunta.

## Cómo trabajar

- Sigue los pasos de `PLAN.md` **de uno en uno**. Al terminar cada paso, muestra la evidencia, **detente y espera
  la confirmación del usuario** antes de empezar el siguiente.
- Si falta una herramienta (Node.js, Docker, Git…), no la instales tú: comprueba la versión, y si no está,
  da al usuario las instrucciones para instalarla y espera.
- Si necesitas contraseñas o credenciales, pide al usuario que las escriba él en el `.env` correspondiente;
  no se las pidas por el chat.
- Flujo de Spec Kit: constitución → specify → clarify → plan → tasks → analyze → implement
  (prompts en `docs/prompts-speckit.md`).
- Después de cambiar un servicio: `npm run build` y `npm test` en su carpeta (`backend/facturas-service` o
  `backend/detalle-facturas-service`).
- Skills: `desplegar-vm1`, `verificar-laboratorio`, `endpoint-cache-aside`.
