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
