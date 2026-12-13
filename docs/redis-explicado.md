# Redis en este proyecto: qué es, dónde está, qué hace y qué no hace

## 1. Qué es Redis

Redis es una **base de datos en memoria** de tipo **clave → valor**. Guarda los datos en la RAM, no en el
disco, y por eso responde en 1–15 ms, frente a los 50–200 ms que tarda PostgreSQL en armar la misma consulta.

Una comparación sencilla: PostgreSQL es el **archivo** donde están todas las facturas ordenadas y completas.
Redis es una **libreta en el escritorio** donde se apunta la última respuesta que se pidió: si alguien vuelve a
preguntar lo mismo pronto, se lee de la libreta en vez de ir al archivo. Cada apunte se borra solo pasado un
rato, para que la libreta no se llene de datos viejos.

En este proyecto Redis es solo una **caché**: una copia temporal de respuestas que ya se calcularon.

## 2. Dónde se encuentra

| Dato | Valor |
|---|---|
| Máquina | **VM 2** `vm-redis`, IP **192.168.56.11** |
| Puerto | **6379** |
| Servicio | `redis-server` (systemd), arranca solo al encender la VM |
| Configuración | `/etc/redis/redis.conf`. El bloque `# >>> laboratorio >>>` lo añade `redis/setup-redis.sh` |
| Escucha en | `127.0.0.1` (la propia VM) y `192.168.56.11` (la red de las VMs) |
| Contraseña | Obligatoria (`requirepass`). Sin ella responde `NOAUTH Authentication required` |
| Quién puede entrar | **Solo la VM 1** (`192.168.56.10`), por el firewall `ufw`. Desde Windows el puerto está cerrado |
| Memoria máxima | 256 MB (`maxmemory 256mb`). Si se llena, borra las claves menos usadas (`allkeys-lru`) |
| Persistencia | `appendonly yes`: guarda un registro en disco para no empezar vacío tras reiniciar |

En la fase de desarrollo (todo en el host), Redis corre en un contenedor de Docker Desktop
(`docker-host/docker-compose.yml`, `127.0.0.1:6379`). El código es el mismo; solo cambia `REDIS_URL`.

## 3. Quién habla con Redis

```
Frontend (host) ──X──► Redis          El frontend NUNCA habla con Redis
Frontend ──► Nginx (VM 1) ─┬─► facturas-service         (VM 1) ──┬─► Redis (VM 2)
                           └─► detalle-facturas-service (VM 1) ──┴─► PostgreSQL (VM 3), solo si Redis no tiene el dato
```

Se conectan a Redis **los dos microservicios** (y nadie más), con la librería `ioredis` y la misma variable de
entorno. Comparten el mismo Redis, pero cada uno guarda sus claves con su propio prefijo:

```
REDIS_URL=redis://:<contraseña>@192.168.56.11:6379
```

## 4. Qué hace: el patrón cache-aside

Cada vez que llega una petición de datos, el microservicio que la recibe hace esto (los dos tienen el mismo
`src/cache/cache.service.ts`):

1. **Pregunta a Redis** por la clave de esa consulta (`GET`).
2. **Si está** → devuelve ese dato. Cabecera `X-Origen-Dato: redis` (muy rápido).
3. **Si no está** → consulta PostgreSQL, **guarda el resultado en Redis con caducidad** (`SET … EX 60`) y lo
   devuelve. Cabecera `X-Origen-Dato: postgres`.
4. **Si Redis no responde** → avisa una sola vez en el log y responde igual desde PostgreSQL. El usuario no ve
   ningún error; solo que todo sale como "PostgreSQL" y algo más lento.

### Claves que se guardan

| Clave | Qué contiene | Ejemplo | Caducidad |
|---|---|---|---|
| `fact:lista:p{página}:t{tamaño}:q{búsqueda}` | Una página de la tabla de facturas | `fact:lista:p1:t20:q` (página 1, sin búsqueda) · `fact:lista:p1:t20:qhanari` | 60 s |
| `fact:cab:{id}` | La cabecera de una factura (fechas, cliente, destino, flete) | `fact:cab:10248` | 60 s |
| `detfact:item:{id}` | Las líneas de una factura y su total (lo guarda `detalle-facturas-service`) | `detfact:item:10248` | 60 s |

- **Prefijo `fact:` o `detfact:`**: indica de qué microservicio es la clave (`fact:` de `facturas-service`,
  `detfact:` de `detalle-facturas-service`), para que no se mezclen aunque compartan Redis.
- **TTL de 60 s** (`CACHE_TTL_SEGUNDOS`): pasado ese tiempo Redis la borra sola y la siguiente consulta vuelve a
  PostgreSQL. Así el dato nunca queda desactualizado más de un minuto.
- El texto buscado se pasa a minúsculas y se quitan los espacios de los extremos, para que "Hanari" y
  " hanari " usen la misma clave.

### Qué se ve en la demostración

| Acción en el frontend | Insignia | Qué pasa en Redis |
|---|---|---|
| Cargar la tabla la primera vez | **PostgreSQL · ~150 ms** | `GET` (no hay) → `SET fact:lista:p1:t20:q … EX 60` |
| Pulsar "Recargar" antes de 60 s | **Redis · ~12 ms** | `GET` (sí hay) |
| Esperar más de 60 s y recargar | PostgreSQL otra vez | La clave caducó |
| Abrir la factura 10248 dos veces | Cabecera y Líneas: PostgreSQL → Redis | `fact:cab:10248` y `detfact:item:10248` |
| Pedir solo la cabecera con `curl` y luego abrir la factura | **Cabecera: Redis · Líneas: PostgreSQL** | Cada microservicio tiene su clave: una ya estaba, la otra no |
| Parar Redis | PostgreSQL siempre; la franja marca Redis en rojo | Nada: está apagado |

## 5. Qué NO hace

| No hace | Por qué |
|---|---|
| **No es la base de datos principal** | Los datos de verdad están en PostgreSQL (Northwind, VM 3). Si se borra todo Redis no se pierde nada |
| **No recibe conexiones del frontend ni de Windows** | El frontend solo habla con la API (regla del proyecto) y el firewall solo deja entrar a la VM 1 |
| **No guarda datos para siempre** | Toda clave tiene TTL de 60 s |
| **No guarda resultados vacíos ni facturas que no existen** | Una búsqueda sin resultados o un 404 siempre se consultan en PostgreSQL, para no llenar la caché de "nada" |
| **No guarda sesiones, usuarios ni contraseñas** | El proyecto no tiene login |
| **No escribe en PostgreSQL ni modifica facturas** | El servicio es de solo lectura; por eso tampoco hace falta invalidar la caché |
| **No decide qué se guarda** | Lo decide facturas-service; Redis solo guarda y entrega |
| **No es obligatorio para que la app funcione** | Si cae, todo sigue desde PostgreSQL (más lento) |
| **No usa comandos peligrosos desde el código** | Prohibidos `FLUSHALL`, `FLUSHDB`, `KEYS` y `CONFIG` en facturas-service |

## 6. Cómo mirarlo con tus propios ojos (dentro de la VM 2)

```bash
ssh anthony@192.168.56.11          # desde PowerShell en Windows
redis-cli                          # abre la consola de Redis
AUTH <contraseña>                  # la que pusiste en setup-redis.sh
PING                               # → PONG
SCAN 0 MATCH fact:* COUNT 100      # claves de facturas-service
SCAN 0 MATCH detfact:* COUNT 100   # claves de detalle-facturas-service
TTL fact:lista:p1:t20:q            # segundos que le quedan (−2 = ya no existe)
GET fact:cab:10248                 # el JSON guardado de la cabecera
GET detfact:item:10248             # el JSON guardado de sus líneas
INFO stats                         # keyspace_hits (aciertos) y keyspace_misses (fallos)
MONITOR                            # ver en vivo cada GET/SET que llega desde la VM 1 (Ctrl+C para salir)
```

Para la prueba de caída (desde PowerShell):

```powershell
ssh -t anthony@192.168.56.11 "sudo systemctl stop redis-server"    # apagar
ssh -t anthony@192.168.56.11 "sudo systemctl start redis-server"   # encender
```

## 7. Archivos del proyecto relacionados

| Archivo | Qué tiene |
|---|---|
| `redis/setup-redis.sh` | Instala Redis en la VM 2, pone contraseña, memoria máxima y firewall |
| `redis/CLAUDE.md` | Reglas y comandos de la VM 2 |
| `backend/*/src/redis/redis.service.ts` | Conexión a Redis con `ioredis`: falla rápido si Redis cae (igual en los dos servicios) |
| `backend/*/src/cache/cache.service.ts` | El patrón cache-aside (pregunta, guarda con TTL, sigue sin Redis) |
| `backend/facturas-service/src/facturas/facturas.service.ts` | Arma las claves `fact:lista:…` y `fact:cab:…` |
| `backend/detalle-facturas-service/src/detalle/detalle.service.ts` | Arma la clave `detfact:item:…` |
| `backend/*/src/salud/salud.controller.ts` | `/salud` de cada servicio: hace `PING` a Redis para la franja de estado |
| `docker-host/docker-compose.yml` | Redis en Docker Desktop para la fase de desarrollo en el host |
