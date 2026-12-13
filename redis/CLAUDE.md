# VM 2: Redis (192.168.56.11)

Esta carpeta describe la máquina de Redis. **Aquí no hay código de aplicación**, solo infraestructura.

## Qué hay en la VM

- Ubuntu Server sin interfaz gráfica, Redis (o Valkey, compatible) instalado con `setup-redis.sh`.
- Escucha en `127.0.0.1` y `192.168.56.11`, puerto `6379`, con contraseña (`requirepass`).
- Firewall (ufw): puerto 6379 abierto **solo** para la VM 1 (`192.168.56.10`). SSH desde la red Host-Only.
- `maxmemory 256mb`, política `allkeys-lru`, persistencia `appendonly yes`.

## Cómo se conectan los microservicios

Los microservicios (en la VM 1) usan la variable de entorno:

```
REDIS_URL=redis://:<contraseña>@192.168.56.11:6379
```

En NestJS se usa `ioredis`:

```ts
import Redis from 'ioredis';
const redis = new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
```

`enableOfflineQueue: false` y `maxRetriesPerRequest: 1` hacen que, si Redis cae, la llamada falle rápido y el
servicio siga con PostgreSQL en vez de quedarse esperando.

## Cómo llega a la VM 2 (por GitHub)

```bash
git clone <url-del-repositorio> ~/lab
cd ~/lab/redis
sudo cp netplan-60-hostonly.yaml /etc/netplan/60-hostonly.yaml   # IP fija 192.168.56.11 (revisar el nombre del adaptador con: ip -br a)
sudo chmod 600 /etc/netplan/60-hostonly.yaml && sudo netplan apply
sudo bash setup-redis.sh                                               # pide la contraseña
```

De todo el repositorio, esta VM solo usa la carpeta `redis/`.

## Reglas para Claude

- No modifiques la configuración de Redis desde el código de los servicios (`CONFIG SET` prohibido).
- Prohibido `FLUSHALL`, `FLUSHDB` y `KEYS *` en código. Para borrar por patrón usa `SCAN` + `DEL`/`UNLINK`.
- Toda clave lleva prefijo del servicio dueño (`fact:` para `facturas-service`, `detfact:` para `detalle-facturas-service`) y TTL. Ver tabla en `docs/arquitectura.md`.
- No guardes datos sensibles en Redis (contraseñas, cédulas completas).
- Para revisar la VM: `ssh <usuario>@192.168.56.11`, luego `redis-cli` (o `valkey-cli`) y `AUTH <contraseña>`.

## Comandos útiles para la demostración (dentro de la VM 2)

```bash
redis-cli                 # luego: AUTH <contraseña>
MONITOR                   # ver en vivo cada comando que llega desde la VM 1
KEYS fact:*               # claves de facturas-service (solo para mirar en la demo, nunca en código)
KEYS detfact:*            # claves de detalle-facturas-service
TTL fact:lista:p1:t20:q   # segundos que le quedan a una clave
INFO stats                # keyspace_hits / keyspace_misses
```
