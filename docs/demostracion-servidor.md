# Demostración del programa · Versión 2: VM 1 con Ubuntu Desktop, VM 2 y VM 3 con Ubuntu Server

Mismo guion que [demostracion-desktop.md](demostracion-desktop.md), adaptado a este montaje:

| Máquina | Sistema | Cómo se muestra |
|---|---|---|
| Host Windows (192.168.56.1) | Windows 11 | Navegador con el frontend + **Windows Terminal** con SSH a la VM 2 y la VM 3 |
| VM 1 `vm-backend` (192.168.56.10) | **Ubuntu Desktop** | Su propia ventana: terminal(es) y editor de texto |
| VM 2 `vm-redis` (192.168.56.11) | **Ubuntu Server** (sin escritorio) | Por SSH desde Windows Terminal (la consola de VirtualBox solo muestra texto) |
| VM 3 `vm-postgres` (192.168.56.12) | **Ubuntu Server** (sin escritorio) | Por SSH desde Windows Terminal |

Cada sección dice: qué se demuestra, qué comando escribir, qué se debe ver y qué archivo de código enseñar.

```
 HOST Windows 192.168.56.1                 VM 1 vm-backend 192.168.56.10 (Desktop)
 ┌──────────────────────┐   HTTP :80   ┌──────────────────────────────────────┐
 │ React (npm run dev)  │ ───────────► │ Docker Compose                       │
 │ localhost:5173       │              │  Nginx ─┬─► facturas-service         │
 │                      │              │         └─► detalle-facturas-service │
 │ Windows Terminal ─SSH┼──┐           └──────────┬───────────────┬───────────┘
 └──────────────────────┘  │             :6379    │               │   :5432
                           │  ┌───────────────────▼──┐   ┌────────▼──────────────┐
                           ├─►│ VM 2 vm-redis        │   │ VM 3 vm-postgres      │
                           └─►│ Server · Redis       │   │ Server · Northwind    │
                              └──────────────────────┘   └───────────────────────┘
```

---

## 0. Preparación (antes de que empiece la clase)

1. Enciende las VMs en orden **VM 3 → VM 2 → VM 1**. La VM 2 y la VM 3 pueden arrancar **sin ventana**
   (en VirtualBox: Iniciar → *Inicio sin interfaz*), o desde PowerShell:
   ```powershell
   & "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" startvm postgresql --type headless
   & "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" startvm redis --type headless
   ```
2. **Windows Terminal con 2 paneles** (uno para cada VM de servidor), desde PowerShell:
   ```powershell
   wt -w 0 new-tab --title "VM 2 Redis" ssh anthony@192.168.56.11 `; split-pane -V --title "VM 3 PostgreSQL" ssh anthony@192.168.56.12
   ```
   (También vale abrir 2 pestañas a mano y escribir `ssh anthony@192.168.56.11` y `ssh anthony@192.168.56.12`.)
3. En la **VM 1** (escritorio) abre **dos** terminales (Ctrl+Alt+T).
4. En las 3 VMs, actualiza el repositorio (las líneas de código citadas aquí son las de la versión con
   2 microservicios): `cd ~/lab && git pull`. Si en la VM 1 todavía no estaba desplegada esa versión:
   `cd ~/lab/backend && docker compose up -d --build && docker compose up -d --force-recreate gateway`
   (tarda unos minutos; el último comando hace que Nginx lea el `nginx.conf` nuevo).
5. Si en la VM 1 `docker ps` dice `permission denied`: cierra sesión en Ubuntu y vuelve a entrar (una vez).
6. En Windows, comprueba que todo responde:
   ```powershell
   curl.exe http://192.168.56.10/api/facturas/salud
   curl.exe http://192.168.56.10/api/detalle-facturas/salud
   ```
   Las dos deben decir `"entorno":"VM1"`, `"redis":{"ok":true…}` y `"postgres":{"ok":true…}`, con
   `"facturas":830` la primera y `"lineas":2155` la segunda.
7. Arranca el frontend (con `frontend/.env.local` → `VITE_API_FACTURAS_URL` y `VITE_API_DETALLE_URL` = `http://192.168.56.10/api`):
   ```powershell
   cd frontend
   npm run dev
   ```
   Abre `http://localhost:5173`.
8. Ten a mano la contraseña de Redis. **No la muestres en pantalla compartida.**
9. Coloca las ventanas: navegador a la izquierda; Windows Terminal (VM 2 y VM 3) abajo a la derecha;
   ventana de la VM 1 arriba a la derecha.

---

## 1. Las 4 máquinas existen, y dos de ellas son servidores

**Qué se demuestra:** cada máquina tiene nombre e IP fija; la VM 2 y la VM 3 no tienen escritorio.

En la **VM 1** y en los **dos paneles de SSH**:
```bash
hostnamectl --static          # vm-backend / vm-redis / vm-postgres
ip -br a show enp0s8          # 192.168.56.10/24 · .11/24 · .12/24
systemctl get-default         # VM 1: graphical.target · VM 2 y VM 3: multi-user.target (sin escritorio)
free -h                       # en los servidores la memoria usada es muy baja (sin entorno gráfico)
```

En **Windows**:
```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object IPAddress -like '192.168.56.*' | Select-Object IPAddress, InterfaceAlias
ping -n 2 192.168.56.10
ping -n 2 192.168.56.11
ping -n 2 192.168.56.12
```

**Configuración que se enseña:**
```bash
sudo cat -n /etc/netplan/60-hostonly.yaml
```
- En la **VM 1 (Desktop)** tiene `renderer: NetworkManager`.
- En la **VM 2 y la VM 3 (Server)** **no** lo tiene: allí la red la gestiona systemd-networkd.
  (Además existe `/etc/netplan/50-cloud-init.yaml` del instalador; el `60-` se aplica después y fija la IP.)

---

## 2. Host (Windows): el frontend React

**Qué se demuestra:** el navegador solo habla con la API de la VM 1.

En la página:
- **Franja "Estado de las máquinas"**, 5 tarjetas en verde y "Entorno: VM1" (se actualiza cada 5 s): Host
  `localhost:5173`, **Facturas** `192.168.56.10`, **Detalle** `192.168.56.10` (los 2 microservicios de la VM 1),
  Redis `192.168.56.11:6379` y PostgreSQL `192.168.56.12:5432 · 830 facturas · 2.155 líneas`.
- **Insignia** junto a "Recargar": `PostgreSQL · ~150 ms` la primera vez, `Redis · ~12 ms` al recargar.
- **Detalle de una factura**: **dos insignias**, "Cabecera" (de `facturas-service`) y "Líneas" (de
  `detalle-facturas-service`). Cada una dice de dónde vino su dato.

F12 → pestaña **Red / Network** → **Recargar**:
- La petición va a `http://192.168.56.10/api/facturas?pagina=1&tamano=20`.
- **Encabezados de respuesta**: `X-Origen-Dato: redis` o `postgres` y `X-Tiempo-Ms`.
- Al abrir una factura salen **2 peticiones a la vez**: `/api/facturas/10248` (cabecera) y
  `/api/detalle-facturas/10248` (líneas). Las dos van a la VM 1; Nginx manda cada una a su microservicio.

**Código que se enseña (VS Code en Windows):**

| Archivo | Línea | Qué explicar |
|---|---|---|
| `frontend/.env.local` | 3–4 | Una URL por microservicio; en las VMs las dos son el gateway `http://192.168.56.10/api` |
| `frontend/src/api/cliente.ts` | 28–31 | Lee las 2 URLs de las variables de entorno (no hay IPs en el código) |
| `frontend/src/api/cliente.ts` | 81 | `fetch(... { cache: 'no-store' })`: cada petición llega de verdad al servicio |
| `frontend/src/api/cliente.ts` | 100 | Lee la cabecera `X-Origen-Dato` para pintar la insignia |
| `frontend/src/api/facturas.ts` y `api/detalle-facturas.ts` | todo | Una función por endpoint; cada archivo habla con un microservicio |
| `frontend/src/componentes/DetalleFactura.tsx` | 48–55 | Las **2 consultas a la vez**: cabecera y líneas (el frontend junta los datos) |
| `frontend/src/componentes/DetalleFactura.tsx` | 113 y 118 | Una insignia por microservicio |
| `frontend/src/componentes/EstadoMaquinas.tsx` | 61–62 y 105 | Consulta los 2 `/salud` cada 5 s y arma las 5 tarjetas |

---

## 3. VM 1 (Desktop): Docker Compose, Nginx y los 2 microservicios

**Qué se demuestra:** en la VM 1 corren 3 contenedores (el gateway y los 2 microservicios); solo el gateway
tiene un puerto abierto hacia fuera.

**Terminal 1 de la VM 1:**
```bash
cd ~/lab/backend
docker compose ps
```
```
SERVICE                    STATUS     PORTS
detalle-facturas-service   Up ...     3002/tcp                 ← microservicio 2, solo interno
facturas-service           Up ...     3001/tcp                 ← microservicio 1, solo interno
gateway                    Up ...     0.0.0.0:80->80/tcp       ← la única puerta de entrada
```
```bash
docker network inspect backend_default --format '{{range .Containers}}{{.Name}} {{.IPv4Address}}{{"\n"}}{{end}}'
docker compose exec -T facturas-service printenv NOMBRE_ENTORNO CACHE_TTL_SEGUNDOS   # VM1 y 60
docker compose exec -T detalle-facturas-service printenv NOMBRE_ENTORNO PORT       # VM1 y 3002
docker compose exec -T facturas-service ls dist                                       # el código compilado
curl http://localhost/api/gateway/salud             # responde Nginx directamente
curl http://localhost/api/facturas/salud            # Nginx → facturas-service → Redis y PostgreSQL
curl http://localhost/api/detalle-facturas/salud    # Nginx → detalle-facturas-service → Redis y PostgreSQL
nc -zv 192.168.56.11 6379                   # succeeded → llega a Redis (VM 2)
nc -zv 192.168.56.12 5432                   # succeeded → llega a PostgreSQL (VM 3)
```
> No ejecutes `printenv` sin argumentos: mostraría `DATABASE_URL` y `REDIS_URL` con las contraseñas.

**Terminal 2 de la VM 1 — peticiones en vivo:**
```bash
cd ~/lab/backend
docker compose logs -f gateway
```
Cada clic en el frontend aparece como una línea que empieza por **`192.168.56.1`** (el host). Al abrir una
factura llegan **dos** líneas juntas: `GET /api/facturas/10248` y `GET /api/detalle-facturas/10248`.

**Código que se enseña** — en la VM 1 hay escritorio, así que puede abrirse con el editor:
```bash
gnome-text-editor ~/lab/backend/docker-compose.yml ~/lab/backend/nginx.conf &
```
(o Archivos → `lab` → doble clic; o `cat -n` en la terminal; o VS Code en Windows).

| Archivo | Línea | Qué explicar |
|---|---|---|
| `backend/docker-compose.yml` | 7–20 | `gateway`: Nginx, publica `80:80`, monta `nginx.conf` |
| `backend/docker-compose.yml` | 23–37 | `facturas-service`: sin `ports`; variables leídas del `.env` |
| `backend/docker-compose.yml` | 41–52 | `detalle-facturas-service`: igual, `PORT 3002`, el mismo `.env` |
| `backend/nginx.conf` | 16–18 | `location /api/facturas` → `proxy_pass http://facturas-service:3001` |
| `backend/nginx.conf` | 23–24 | `location /api/detalle-facturas` → `proxy_pass http://detalle-facturas-service:3002` |
| `backend/nginx.conf` | 28–31 | `/api/gateway/salud`: Nginx contesta solo |
| `backend/facturas-service/Dockerfile` | todo | Imagen en 2 etapas: compila y luego solo copia `dist/` (igual en el otro servicio) |
| `backend/facturas-service/src/main.ts` | todo | Prefijo `/api/facturas`, CORS y cabeceras expuestas |
| `backend/detalle-facturas-service/src/main.ts` | 17 | Prefijo `/api/detalle-facturas` |
| `backend/facturas-service/src/facturas/facturas.controller.ts` | 17–18 | Pone `X-Origen-Dato` y `X-Tiempo-Ms` |
| `backend/detalle-facturas-service/src/detalle/detalle.controller.ts` | 14–15 | Lo mismo en el microservicio 2 |

---

## 4. VM 2 (Server): Redis — panel izquierdo de Windows Terminal

**Qué se demuestra:** Redis corre en un servidor sin escritorio, solo lo usa la VM 1 y guarda las respuestas 60 s.

```bash
systemctl status redis-server --no-pager | head -5      # active (running)
ss -tn state established '( sport = :6379 )'            # Peer Address: 192.168.56.10 → la VM 1 conectada
```
```bash
redis-cli
```
```
AUTH <tu-contraseña>
PING                              → PONG
CLIENT LIST                       → 2 clientes, los dos addr=192.168.56.10:xxxxx (un microservicio cada uno)
SCAN 0 MATCH fact:* COUNT 100     → fact:lista:p1:t20:q, fact:cab:10248 …   (de facturas-service)
SCAN 0 MATCH detfact:* COUNT 100  → detfact:item:10248 …                     (de detalle-facturas-service)
TTL fact:lista:p1:t20:q           → segundos que le quedan (-2 = ya caducó)
GET fact:cab:10248                → el JSON guardado de la cabecera
GET detfact:item:10248            → el JSON guardado de sus líneas
INFO stats                        → keyspace_hits (aciertos) y keyspace_misses (fallos)
```
**En vivo:** escribe `MONITOR` y pulsa **Recargar** o abre una factura:
```
"GET" "fact:lista:p1:t20:q"                       ← la VM 1 pregunta primero a Redis
"SET" "fact:lista:p1:t20:q" "{...}" "EX" "60"     ← no estaba: lo guarda 60 s
"GET" "fact:lista:p1:t20:q"                       ← al recargar: ya está, no se va a PostgreSQL
"GET" "fact:cab:10248"                            ← al abrir una factura, cada microservicio
"GET" "detfact:item:10248"                        ←   pregunta por SU clave
```
Ctrl+C para salir.

Configuración y seguridad (sin enseñar la contraseña):
```bash
sudo sed -n '/>>> laboratorio/,/<<< laboratorio/p' /etc/redis/redis.conf | grep -v requirepass
sudo ufw status       # 22 desde 192.168.56.0/24 · 6379 ALLOW 192.168.56.10 (solo la VM 1)
```

**Código que se enseña** — en el servidor no hay editor gráfico: `less -N` (q para salir) o VS Code en Windows:
```bash
less -N ~/lab/redis/setup-redis.sh
```

| Archivo | Línea | Qué explicar |
|---|---|---|
| `backend/facturas-service/src/redis/redis.service.ts` | 21 | `maxRetriesPerRequest: 1`, sin cola: si Redis cae, falla rápido |
| `backend/facturas-service/src/redis/redis.service.ts` | 28 y 35 | Aviso al caer y al volver |
| `backend/facturas-service/src/cache/cache.service.ts` | 37, 46, 49 | Los 3 pasos del cache-aside (el otro servicio tiene el mismo archivo) |
| `backend/facturas-service/src/facturas/facturas.service.ts` | 43 y 71 | Claves `fact:lista:…` y `fact:cab:…` |
| `backend/detalle-facturas-service/src/detalle/detalle.service.ts` | 35 | Clave `detfact:item:…` (prefijo propio del microservicio 2) |
| `redis/setup-redis.sh` | bloque `cat >> "$CONF"` | bind, contraseña, 256 MB, allkeys-lru, firewall |

Más detalle: [redis-explicado.md](redis-explicado.md).

---

## 5. VM 3 (Server): PostgreSQL con Northwind — panel derecho de Windows Terminal

**Qué se demuestra:** la base tiene los datos reales y solo entra `nw_lector` (solo lectura) desde la VM 1.

```bash
systemctl status postgresql --no-pager | head -5
sudo -u postgres psql -d northwind -c "SELECT (SELECT count(*) FROM orders) AS facturas, (SELECT count(*) FROM order_details) AS lineas;"
```
→ `830 | 2155`.

**En vivo — conexiones desde la VM 1:**
```bash
watch -n 1 'ss -tn state established "( sport = :5432 )"'
```
Pulsa **Recargar**: aparecen conexiones con **Peer Address 192.168.56.10**. Si el dato salió de Redis, no
aparece nada nuevo. Ctrl+C para salir.

**Qué SQL ejecutó el microservicio** (justo después de una consulta; las conexiones inactivas se cierran a ~10 s):
```bash
sudo -u postgres psql -d northwind -c "SELECT usename, client_addr, state, left(query, 90) AS ultima_consulta FROM pg_stat_activity WHERE usename = 'nw_lector';"
```
→ `nw_lector | 192.168.56.10 | idle | SELECT …`. Tras abrir una factura hay conexiones de **los dos**
microservicios: `… FROM orders` (cabecera) y `… FROM order_details` (líneas).

**Solo lectura y seguridad:**
```bash
sudo -u postgres psql -d northwind -c "\dp orders"     # nw_lector=r/postgres → solo SELECT
sudo sed -n '/>>> laboratorio/,/<<< laboratorio/p' /etc/postgresql/*/main/pg_hba.conf
sudo ufw status       # 5432 ALLOW 192.168.56.10
```

**Código que se enseña** (`less -N ~/lab/postgres/setup-postgres.sh` o VS Code en Windows):

| Archivo | Línea | Qué explicar |
|---|---|---|
| `backend/facturas-service/src/facturas/facturas.repository.ts` | 86 | Filtro con `$1`, `$2` (parametrizado, sin inyección SQL) |
| `backend/facturas-service/src/facturas/facturas.repository.ts` | 91 | `SQL_LISTAR`: `orders` + total desde `order_details` |
| `backend/facturas-service/src/facturas/facturas.repository.ts` | 110 | `SQL_CABECERA`: cabecera de una factura |
| `backend/detalle-facturas-service/src/detalle/detalle.repository.ts` | 37 | `SQL_LINEAS`: líneas (`order_details` + `products`) del microservicio 2 |
| `backend/facturas-service/src/postgres/postgres.service.ts` | todo | Pool de conexiones y `consultar(sql, parametros)` |
| `backend/facturas-service/src/salud/salud.controller.ts` | 58 | `SELECT count(*)` que da el "830 facturas" |
| `backend/detalle-facturas-service/src/salud/salud.controller.ts` | 58 | Igual, el "2.155 líneas" (`order_details`) |
| `postgres/setup-postgres.sh` | pasos 1–5 | listen_addresses, pg_hba, Northwind, `GRANT SELECT`, firewall |

---

## 6. El recorrido completo en vivo (guion de ~5 minutos)

Con todo a la vista: **VM 1 terminal 2** con `docker compose logs -f gateway`, **panel VM 2** con `MONITOR`,
**panel VM 3** con `watch … :5432`.

| # | Acción en el frontend | Navegador | VM 1 (gateway) | VM 2 (Redis) | VM 3 (PostgreSQL) |
|---|---|---|---|---|---|
| 1 | Abrir la página | Franja con 5 verdes | `GET /api/facturas/salud` y `/api/detalle-facturas/salud` cada 5 s | `PING` (de los 2) | conexiones de `.10` (count) |
| 2 | Primera carga de la tabla | `PostgreSQL · ~150 ms` | `GET /api/facturas?pagina=1…` | `GET` (nada) → `SET … EX 60` | conexiones de `.10` |
| 3 | Pulsar **Recargar** | `Redis · ~12 ms` | otra línea `GET` | solo `GET` | **nada** nuevo |
| 4 | Abrir la factura 10248 | Cabecera y Líneas: `PostgreSQL` | `GET /api/facturas/10248` y `GET /api/detalle-facturas/10248` | `SET fact:cab:10248` y `SET detfact:item:10248` | conexiones de `.10` |
| 5 | Recargar el detalle | Las 2 insignias: `Redis` | 2 líneas | solo 2 `GET` | nada |
| 5b | En Windows `curl.exe http://192.168.56.10/api/facturas/10251` y luego abrir la 10251 | **Cabecera: Redis · Líneas: PostgreSQL** | 3 líneas | `GET fact:cab:10251` (estaba) y `SET detfact:item:10251` | 1 conexión (solo las líneas) |
| 6 | Buscar "hanari" | `PostgreSQL` | `GET …&buscar=hanari` | `SET fact:lista:p1:t20:qhanari` | conexión |
| 7 | Esperar 60 s y recargar | `PostgreSQL` otra vez | otra línea | la clave caducó: `GET` → `SET` | conexión |

Frase para cerrar: *"El navegador solo habla con la VM 1. Allí hay 2 microservicios que no se llaman entre sí:
uno da las facturas y otro su detalle, y el frontend junta los datos. Cada uno pregunta primero a Redis
(servidor VM 2) y solo si no tiene el dato va a PostgreSQL (servidor VM 3); el resultado se guarda en Redis 60 segundos.
Redis y PostgreSQL están en servidores sin escritorio, como en un entorno real."*

---

## 7. Lo que NO se puede conectar (seguridad)

```powershell
Test-NetConnection 192.168.56.10 -Port 80      # True  → la puerta de entrada
Test-NetConnection 192.168.56.11 -Port 6379    # False → Redis cerrado para el host
Test-NetConnection 192.168.56.12 -Port 5432    # False → PostgreSQL cerrado para el host
.\scripts\verificar.ps1 -Usuario anthony       # todo de una vez
```
Nota: el host sí puede entrar por **SSH (22)** a los servidores —así se administran—, pero no a sus puertos de
datos. En la VM 2 y la VM 3, `sudo ufw status` lo muestra.

---

## 8. Pruebas de caída (opcional, muy visual)

**Redis apagado → la aplicación sigue funcionando** (panel VM 2):
```bash
sudo systemctl stop redis-server
```
En ≤ 5 s la tarjeta Redis se pone **roja**; la tabla sigue cargando, siempre con `PostgreSQL`. En la VM 1,
`docker compose logs facturas-service` muestra `Redis no disponible (192.168.56.11:6379); se responde desde PostgreSQL`.
```bash
sudo systemctl start redis-server       # la tarjeta vuelve a verde
```

**Un microservicio apagado → el otro sigue funcionando** (en la VM 1):
```bash
cd ~/lab/backend && docker compose stop detalle-facturas-service
```
En ≤ 5 s la tarjeta **Detalle** se pone roja y PostgreSQL deja de mostrar las líneas. La tabla sigue
funcionando y, al abrir una factura, se ve su cabecera; solo el bloque de líneas muestra el error con
"Reintentar", nombrando a `detalle-facturas-service`. Demuestra que son independientes.
```bash
docker compose start detalle-facturas-service       # luego "Reintentar" en el panel → vuelven las líneas
```

**PostgreSQL apagado → lo que ya estaba en caché aún se ve** (panel VM 3):
```bash
sudo systemctl stop postgresql
```
Tarjeta PostgreSQL en rojo. Una página recargada hace menos de 60 s sigue saliendo de `Redis`; una nueva muestra
el aviso de error con "Reintentar".
```bash
sudo systemctl start postgresql
```

**Extra de servidor:** apagar y encender la VM 2 sin tocar su ventana:
```powershell
& "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" controlvm redis acpipowerbutton
& "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" startvm redis --type headless
```
Al volver, Redis arranca solo (servicio habilitado) y la tarjeta vuelve a verde sin reiniciar nada en la VM 1.

---

## 9. Chuleta: un comando por máquina

| Máquina | Para demostrar | Comando |
|---|---|---|
| Host | Que llega al gateway | `curl.exe -i http://192.168.56.10/api/facturas/10248` (ver `X-Origen-Dato`) |
| Host | El microservicio 2 | `curl.exe -i http://192.168.56.10/api/detalle-facturas/10248` |
| Host | Seguridad completa | `.\scripts\verificar.ps1 -Usuario anthony` |
| Host | Abrir los 2 servidores | Windows Terminal con 2 paneles por SSH (§0, paso 2) |
| VM 1 | Contenedores (3) | `cd ~/lab/backend && docker compose ps` |
| VM 1 | Peticiones en vivo | `docker compose logs -f gateway` |
| VM 1 | Llega a VM 2 y VM 3 | `nc -zv 192.168.56.11 6379; nc -zv 192.168.56.12 5432` |
| VM 2 | Es servidor | `systemctl get-default` → `multi-user.target` |
| VM 2 | Caché en vivo | `redis-cli` → `AUTH …` → `MONITOR` |
| VM 2 | Quién está conectado | `ss -tn state established '( sport = :6379 )'` |
| VM 3 | Datos | `sudo -u postgres psql -d northwind -c "SELECT count(*) FROM orders;"` |
| VM 3 | Quién consulta y qué SQL | consulta a `pg_stat_activity` (§5) |

---

## 10. Mapa del código (qué archivo hace cada cosa)

| Pieza | Archivo | Qué hace |
|---|---|---|
| Frontend | `frontend/src/api/cliente.ts` | Único punto de salida hacia la API (una URL por microservicio); lee las cabeceras de demostración |
| Frontend | `frontend/src/api/facturas.ts` · `api/detalle-facturas.ts` | Las llamadas a cada microservicio |
| Frontend | `frontend/src/componentes/TablaFacturas.tsx` | Tabla, búsqueda, paginación, insignia de origen |
| Frontend | `frontend/src/componentes/DetalleFactura.tsx` | Pide cabecera y líneas a la vez y las junta (2 insignias) |
| Frontend | `frontend/src/componentes/EstadoMaquinas.tsx` | Franja de 5 tarjetas (los 2 microservicios por separado) |
| VM 1 | `backend/docker-compose.yml` | Los 3 contenedores y sus variables |
| VM 1 | `backend/nginx.conf` | Gateway: `/api/facturas` → microservicio 1, `/api/detalle-facturas` → microservicio 2 |
| VM 1 | `backend/facturas-service/src/main.ts` | Arranque, prefijo, CORS, validación |
| VM 1 | `…/facturas/facturas.controller.ts` | Rutas HTTP y cabeceras `X-Origen-Dato` / `X-Tiempo-Ms` |
| VM 1 | `…/facturas/facturas.service.ts` | Claves de caché y medición de tiempo |
| VM 1 → VM 2 | `…/cache/cache.service.ts` + `…/redis/redis.service.ts` | Cache-aside con Redis |
| VM 1 → VM 3 | `…/facturas/facturas.repository.ts` + `…/postgres/postgres.service.ts` | Las consultas SQL de `orders` |
| VM 1 | `…/salud/salud.controller.ts` | `GET /api/facturas/salud` |
| VM 1 (micro 2) | `backend/detalle-facturas-service/src/detalle/` | Controlador, servicio (`detfact:`), repositorio (`SQL_LINEAS`) y DTO |
| VM 1 (micro 2) | `backend/detalle-facturas-service/src/salud/salud.controller.ts` | `GET /api/detalle-facturas/salud` |
| VM 2 | `redis/setup-redis.sh` | Instalación y seguridad de Redis |
| VM 3 | `postgres/setup-postgres.sh` | Instalación, Northwind, `nw_lector` y seguridad |

Todos los archivos están comentados para poder leerlos durante la explicación.
