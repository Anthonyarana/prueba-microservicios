# lab-microservicios: facturas de Northwind

Frontend React en el host (Windows) + 3 máquinas virtuales Ubuntu Server (backend, Redis, PostgreSQL).
Un microservicio NestJS hace `SELECT` de `orders` y `order_details` de Northwind con caché en Redis.
Se desarrolla con Spec Kit y Claude Code siguiendo **`PLAN.md`** paso a paso.

## Una carpeta por máquina

| Carpeta | Máquina | Qué contiene |
|---|---|---|
| `frontend/` | Host | React + Vite (tabla de facturas y detalle) |
| `docker-host/` | Host | Docker Desktop: Redis + PostgreSQL con Northwind para probar sin las VMs |
| `backend/` | VM 1 `192.168.56.10` | `facturas-service/` (NestJS) + Docker Compose + Nginx + script de Docker |
| `redis/` | VM 2 `192.168.56.11` | Script de instalación de Redis + IP fija |
| `postgres/` | VM 3 `192.168.56.12` | Script de PostgreSQL + carga de Northwind + usuario de solo lectura + IP fija |
| `scripts/` | Host | `verificar.ps1`: comprueba la red entre las 4 máquinas |
| `docs/` | — | Arquitectura, prompts de Spec Kit, enunciado |
| `.claude/skills/` | — | Skills para Claude Code |

## Flujo

1. Se construye y prueba todo en el host (`frontend/`, `docker-host/`, `backend/facturas-service/`).
2. Se sube a GitHub (sin `.env` ni el `.sql` descargado).
3. En cada VM: `git clone <url> ~/lab` y se usa solo su carpeta.
4. Actualizar la VM 1: `cd ~/lab && git pull && cd backend && docker compose up -d --build`.

## Entregable 1: ejecutar todo en el host

Requisitos: Node.js 24, Docker Desktop y el archivo `northwind.sql` copiado en `docker-host/init/01-northwind.sql`.

**1. Redis y PostgreSQL con Northwind** (Docker Desktop):

```powershell
Copy-Item docker-host/.env.example docker-host/.env      # escribir las 3 contraseñas
docker compose --project-directory docker-host -f docker-host/docker-compose.yml up -d
```

PostgreSQL queda en `127.0.0.1:5433` (el 5432 lo usa un PostgreSQL instalado en Windows) y Redis en `127.0.0.1:6379`.

**2. Microservicio** (`http://localhost:3001/api/facturas`):

```powershell
cd backend/facturas-service
Copy-Item .env.example .env        # las mismas contraseñas de nw_lector y Redis
npm install
npm run start:dev
```

**3. Frontend** (`http://localhost:5173`):

```powershell
cd frontend
# .env.local: VITE_USAR_DATOS_PRUEBA=false y VITE_API_URL=http://localhost:3001/api
npm install
npm run dev
```

**Comprobaciones rápidas**

| Qué | Cómo | Esperado |
|---|---|---|
| Estado | `Invoke-RestMethod http://localhost:3001/api/facturas/salud` | Redis y PostgreSQL `ok: true`, 830 facturas |
| Caché | Pulsar "Recargar" en la tabla | La insignia pasa de PostgreSQL a Redis |
| Redis caído | `docker compose ... stop redis` | La franja marca Redis en rojo y la tabla sigue cargando desde PostgreSQL |
| Pruebas | `npm test` en `backend/facturas-service` | 31 pruebas en verde |
