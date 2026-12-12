# PLAN.md: facturas de Northwind, paso a paso

Plan para Claude Code. Léelo junto con `CLAUDE.md` antes de empezar.

## Cómo trabajar con este plan

1. Haz **un paso a la vez**, en orden.
2. Al empezar un paso, primero **comprueba** lo que el paso indica (versiones, archivos, servicios).
3. Si falta una herramienta, **no la instales tú**: da al usuario las instrucciones de instalación y espera.
4. Si hacen falta contraseñas, el usuario las escribe en el `.env` indicado. No las pidas por el chat.
5. Al terminar, muestra la evidencia del "Terminado cuando", **detente** y pregunta:
   "¿Paso N terminado? ¿Sigo con el paso N+1?". No avances sin un sí.

## Objetivo

Un microservicio (`backend/facturas-service`, NestJS) hace `SELECT` sobre `orders` (facturas) y `order_details`
(detalle) de **Northwind** en PostgreSQL, con caché en Redis. El frontend (React) muestra la tabla de facturas y
el detalle de la elegida, indicando si el dato vino de Redis o de PostgreSQL y cuánto tardó.

Primero todo se construye y prueba **en el host**. Después se sube a **GitHub** y cada VM hace `git clone`
y usa solo su carpeta.

| Carpeta | Dónde se usa | Qué es |
|---|---|---|
| `frontend/` | Host | React + Vite |
| `docker-host/` | Host | Docker Desktop: Redis + PostgreSQL con Northwind para probar |
| `backend/` | VM 1 `192.168.56.10` | Docker Compose: Nginx + `facturas-service` |
| `redis/` | VM 2 `192.168.56.11` | Script de instalación de Redis |
| `postgres/` | VM 3 `192.168.56.12` | Script de PostgreSQL + Northwind + usuario `nw_lector` |

---

## Paso 0: contexto y Spec Kit

**Comprueba:** `git --version`, `specify version` (o `specify check`), que existe `.specify/`.
Si falta Spec Kit o Git, da las instrucciones y espera.

**Haz:** el prompt 0 y la constitución de `docs/prompts-speckit.md`. Luego `/speckit-specify`, `/speckit-clarify`,
`/speckit-plan`, `/speckit-tasks` y `/speckit-analyze` de la feature 001. Muestra `spec.md` y `plan.md`.

**Terminado cuando:** existen la constitución y `specs/001-.../tasks.md`, y el usuario aprobó el plan.

---

## Paso 1: herramientas del frontend

**Comprueba:** `node -v` (LTS, 20 o superior) y `npm -v`.

**Si falta Node.js**, indica al usuario:

```powershell
winget install OpenJS.NodeJS.LTS
# cerrar y volver a abrir PowerShell
node -v
npm -v
```

(Alternativa: descargar el instalador LTS de https://nodejs.org.) React no se instala aparte: viene con el proyecto
de Vite en el Paso 2.

**Terminado cuando:** `node -v` y `npm -v` responden.

---

## Paso 2: frontend React con datos de prueba

**Haz** (sigue `frontend/CLAUDE.md`):
1. Crear el proyecto Vite `react-ts` dentro de `frontend/` sin borrar `frontend/CLAUDE.md`.
2. Instalar TanStack Query y Tailwind CSS.
3. Construir la página: franja de estado, tabla de facturas con paginación y búsqueda, detalle de factura,
   insignia de origen. Usar **datos de prueba** (`VITE_USAR_DATOS_PRUEBA=true` en `frontend/.env.local`).
4. `npm run build`.

**Terminado cuando:** `npm run dev` abre `http://localhost:5173`, se ve la tabla con las facturas de prueba, al hacer
clic en la 10248 aparecen sus 3 líneas y total 440.00, y `npm run build` no da errores. Haz `git commit`.

---

## Paso 3: Docker en el host

**Comprueba:** `docker version` y `docker compose version`. Que Docker Desktop esté abierto.

**Si falta Docker**, indica al usuario:

```powershell
wsl --install                       # si WSL 2 no está instalado; reiniciar si lo pide
winget install Docker.DockerDesktop
# abrir Docker Desktop, aceptar los términos y esperar a "Engine running"
docker version
docker run --rm hello-world
```

**Terminado cuando:** `docker run --rm hello-world` funciona.

---

## Paso 4: Redis y PostgreSQL con Northwind en el host (`docker-host/`)

**Comprueba:** si el usuario ya tiene un `northwind.sql` propio. Si lo tiene, cópialo como
`docker-host/init/01-northwind.sql`. Si no, descárgalo:

```powershell
cd docker-host
Invoke-WebRequest https://raw.githubusercontent.com/pthom/northwind_psql/master/northwind.sql -OutFile init/01-northwind.sql
```

**El usuario:** copia `docker-host/.env.example` a `docker-host/.env` y pone las contraseñas (solo letras y números).
Avísale y espera.

**Haz:** `cd docker-host; docker compose up -d`, espera a que PostgreSQL esté listo y comprueba
(ver `docker-host/CLAUDE.md`).

**Terminado cuando:** `orders` = 830, `order_details` = 2155 consultando con `nw_lector`; `nw_lector` **no** puede
hacer `INSERT` (probarlo y mostrar "permission denied"); Redis responde `PONG`; las dos consultas de referencia de
`backend/facturas-service/CLAUDE.md` devuelven filas.

---

## Paso 5: microservicio `facturas-service` en el host

**El usuario:** copia `backend/facturas-service/.env.example` a `.env` con las mismas claves de `docker-host/.env`.

**Haz:** `/speckit-implement` solo del backend, siguiendo `backend/facturas-service/CLAUDE.md` y la skill
`endpoint-cache-aside`. Arrancar con `npm run start:dev`.

**Terminado cuando** (mostrar evidencia):
- [ ] `npm run build` y `npm test` pasan.
- [ ] `GET http://localhost:3001/api/facturas` → 20 facturas y `total` = 830.
- [ ] Primera llamada `X-Origen-Dato: postgres`, la segunda `redis` con menor `X-Tiempo-Ms`.
- [ ] `GET /api/facturas/10248` → 3 líneas y total 440.00; `/api/facturas/99999` → 404; `?tamano=0` → 400.
- [ ] Con Redis detenido (`docker compose stop redis` en `docker-host/`), el listado sigue funcionando y `/salud`
      marca Redis caído. Volver a encenderlo.
- [ ] `git commit`.

---

## Paso 6: conectar el frontend al backend

**El usuario:** en `frontend/.env.local`, `VITE_USAR_DATOS_PRUEBA=false` y `VITE_API_URL=http://localhost:3001/api`.

**Terminado cuando:** el frontend muestra las 830 facturas reales, la búsqueda y el detalle funcionan, y la insignia
cambia entre "PostgreSQL" y "Redis" al recargar. `git commit`.

---

## Paso 7: subir a GitHub

**Comprueba:** `git status`, que `.env`, `node_modules/` y `docker-host/init/01-northwind.sql` **no** aparecen para subir.

**El usuario:** crea el repositorio vacío en GitHub (público o privado) y te da la URL.

**Haz** (confirma antes del `push`):

```powershell
git remote add origin <url>
git branch -M main
git push -u origin main
```

**Terminado cuando:** el repositorio en GitHub muestra las carpetas `frontend/`, `backend/`, `redis/`, `postgres/`,
`docker-host/`, `docs/` y ningún `.env`.

Nota: si el repositorio es privado, las VMs necesitan credenciales para clonar (token de GitHub o llave SSH de
despliegue). Si es público, basta la URL; no hay secretos en el repositorio.

---

## Paso 8: llevarlo a las VMs

Requisitos (los hace el usuario): Ubuntu Server en las 3 VMs, adaptador NAT + Host-Only, OpenSSH, y que el host
entre por SSH a cada una. Claude puede ayudar por SSH o por el MCP de SSH, pero los comandos con `sudo` y las
contraseñas los ejecuta el usuario, salvo que autorice otra cosa en ese momento.

**Orden: VM 3 → VM 2 → VM 1** (la VM 1 necesita que las otras dos ya respondan).

| VM | Comandos (dentro de la VM) |
|---|---|
| VM 3 PostgreSQL | `git clone <url> ~/lab && cd ~/lab/postgres` → IP fija con `netplan-60-hostonly.yaml` → `sudo bash setup-postgres.sh` |
| VM 2 Redis | `git clone <url> ~/lab && cd ~/lab/redis` → IP fija → `sudo bash setup-redis.sh` |
| VM 1 backend | `git clone <url> ~/lab && cd ~/lab/backend` → IP fija → `sudo bash setup-docker.sh` → volver a entrar por SSH → `cp .env.example .env` (el usuario pone las claves) → `docker compose up -d --build` |

Comandos exactos en el `CLAUDE.md` de cada carpeta. Para las actualizaciones siguientes basta con
`git pull` en la VM 1 y `docker compose up -d --build` (skill `desplegar-vm1`).

**Reglas al usar el MCP de SSH:** decir en qué VM y qué hace cada comando antes de ejecutarlo; sin `sudo` salvo
autorización; prohibido `rm -rf` fuera de `~/lab`, `docker system prune`, `docker compose down -v`, `DROP`,
`FLUSHALL`, o cambiar `pg_hba.conf`, `redis.conf` o ufw sin confirmación; no mostrar `.env` ni contraseñas.

**Terminado cuando:**
- [ ] Desde la VM 1: `nc -zv 192.168.56.11 6379` y `nc -zv 192.168.56.12 5432` → `succeeded`.
- [ ] `.\scripts\verificar.ps1 -Usuario <usuario>` desde el host: gateway abierto; Redis y PostgreSQL **cerrados** desde el host.
- [ ] `http://192.168.56.10/api/facturas/salud` → `entorno: VM1`, `redis.ok` y `postgres.ok` en `true`.
- [ ] Las pruebas del Paso 5 pasan contra `http://192.168.56.10/api`.

---

## Paso 9: frontend contra las VMs y demostración

**El usuario:** en `frontend/.env.local`, `VITE_API_URL=http://192.168.56.10/api`; reiniciar `npm run dev`.
Puede cerrar Docker Desktop para liberar memoria.

| Paso | Acción | Qué se ve |
|---|---|---|
| 1 | Abrir el frontend | Franja de estado en verde: VM 1, VM 2, VM 3 |
| 2 | VM 2: `redis-cli` → `AUTH <clave>` → `MONITOR` | Redis esperando comandos |
| 3 | VM 3: activar `log_statement = 'all'` y `tail -f` del log (ver `postgres/CLAUDE.md`) | PostgreSQL esperando consultas |
| 4 | Cargar la tabla | Insignia "PostgreSQL"; `SELECT` en la VM 3 y `SET fact:lista...` en la VM 2 |
| 5 | Pulsar "Recargar" | Insignia "Redis", menos ms; nada nuevo en la VM 3 |
| 6 | Abrir la factura 10248 | 3 líneas; mismo patrón PostgreSQL → Redis |
| 7 | VM 2: `sudo systemctl stop redis-server` | La franja marca Redis caído; la tabla sigue cargando desde PostgreSQL |
| 8 | Encender Redis; desactivar `log_statement` | Todo en verde |
