# Laboratorio: facturas de Northwind en host + 3 máquinas virtuales

Lee este archivo completo antes de cualquier tarea. Cada carpeta importante tiene su propio
`CLAUDE.md` con reglas específicas: léelo antes de crear o modificar archivos en esa carpeta.
El plan de trabajo paso a paso está en `PLAN.md`.

## Qué es este proyecto

Trabajo académico: un microservicio hace `SELECT` sobre las tablas `orders` (facturas) y
`order_details` (detalle de factura) de la base de ejemplo **Northwind** en PostgreSQL, con caché en
Redis, y un frontend muestra el resultado en una tabla. Se debe demostrar cómo se comunican 4 máquinas:

| Máquina | Rol | IP (red Host-Only de VirtualBox) | Puertos |
|---|---|---|---|
| Host (Windows) | Frontend React (Vite) + desarrollo con Claude Code | 192.168.56.1 | 5173 (dev) |
| VM 1 `vm-backend` | Gateway Nginx + `facturas-service` (NestJS) en Docker | 192.168.56.10 | 80 (gateway), 22 |
| VM 2 `vm-redis` | Redis (caché) | 192.168.56.11 | 6379 (solo desde VM 1), 22 |
| VM 3 `vm-postgres` | PostgreSQL con la base `northwind` | 192.168.56.12 | 5432 (solo desde VM 1), 22 |

Flujo: Frontend (host) → Gateway Nginx (VM 1:80) → `facturas-service` (VM 1) → Redis (VM 2) y,
si no está el dato, PostgreSQL (VM 3) → respuesta por el mismo camino.

Detalle: `docs/arquitectura.md`. Enunciado: `docs/enunciado-docente.md`.

## Dos entornos, el mismo código

| Entorno | Dónde corre PostgreSQL y Redis | Dónde corre el microservicio | URL que usa el frontend |
|---|---|---|---|
| **Desarrollo (fase host)** | Contenedores en Docker Desktop del host (`docker-host/`) | En el host con `npm run start:dev` | `http://localhost:3001/api` |
| **Laboratorio (fase VMs)** | VM 2 y VM 3 (instalados con sus scripts) | VM 1 en Docker detrás de Nginx | `http://192.168.56.10/api` |

Solo cambian las variables de entorno (`DATABASE_URL`, `REDIS_URL`, `VITE_API_URL`). **Nunca** escribas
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
backend/facturas-service/    ← VM 1: microservicio NestJS de solo lectura (orders + order_details)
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
3. **Solo lectura**: el microservicio únicamente hace `SELECT` sobre Northwind con un usuario de solo
   lectura (`nw_lector`). No se crean, modifican ni borran tablas ni datos de Northwind.
4. **SQL explícito y parametrizado** (`pg`, consultas con `$1`, `$2`…). Nada de concatenar texto del usuario en SQL.
5. **El frontend nunca se conecta a Redis ni a PostgreSQL.** Solo habla con la API.
6. **Redis**: claves con prefijo `fact:`, siempre con TTL. Si Redis falla, el servicio responde desde PostgreSQL.
7. **Configuración por variables de entorno**. `.env` nunca se sube a Git; sí `.env.example`.
8. **Demostración**: toda respuesta de datos incluye las cabeceras `X-Origen-Dato` (`redis` | `postgres`)
   y `X-Tiempo-Ms`; el servicio expone `GET /api/facturas/salud` con el estado de Redis y PostgreSQL.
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
- Después de cambiar el servicio: `npm run build` y `npm test` en `backend/facturas-service`.
- Skills: `desplegar-vm1`, `verificar-laboratorio`, `endpoint-cache-aside`.
