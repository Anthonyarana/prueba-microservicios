# backend: VM 1 (192.168.56.10)

Todo lo que corre en la VM 1: **Docker Compose** con el gateway Nginx y los **dos microservicios**,
`facturas-service` (`orders`) y `detalle-facturas-service` (`order_details`). `facturas-service` llama a
`detalle-facturas-service` por HTTP dentro de la VM 1 (sin pasar por Nginx) para armar la factura completa; nunca
al revés. La dirección la da `DETALLE_FACTURAS_URL`: en el compose `http://detalle-facturas-service:3002` y en la
unidad systemd del modo sin Docker `http://127.0.0.1:3002` (por eso no va en `.env`).
Redis (VM 2) y PostgreSQL (VM 3) **no** se declaran aquí: están en otras máquinas.

## Archivos

| Archivo | Qué hace |
|---|---|
| `facturas-service/` | Microservicio 1: listado y factura completa; pide las líneas al 2 (ver su `CLAUDE.md`) |
| `detalle-facturas-service/` | Microservicio 2: líneas de la factura; lo llama el 1 (ver su `CLAUDE.md`) |
| `docker-compose.yml` | Gateway + los 2 microservicios (cada uno se construye desde su carpeta) |
| `nginx.conf` | Rutas `/api/facturas` → 3001, `/api/detalle-facturas` → 3002 y salud del gateway |
| `.env.example` | Plantilla; en la VM se copia a `.env`, que usan **los dos** microservicios (nunca se sube a GitHub) |
| `setup-docker.sh` | Instala Docker en la VM 1 y abre el firewall (22 y 80 desde la red Host-Only) |
| `netplan-60-hostonly.yaml` | IP fija 192.168.56.10 |
| `sin-docker/` | **Solo en la rama `vm1-sin-docker`**: los 2 microservicios con Node.js y Nginx instalados, sin Docker, para comparar (ver `docs/guia-vm1-sin-docker.md`) |

## Cómo llega a la VM 1 (por GitHub)

```bash
# Primera vez
git clone <url-del-repositorio> ~/lab
cd ~/lab/backend
sudo bash setup-docker.sh          # luego salir y volver a entrar por SSH
cp .env.example .env && nano .env  # el usuario pone las claves
docker compose up -d --build

# Cada actualización
cd ~/lab && git pull && cd backend && docker compose up -d --build
# Si cambió nginx.conf: el gateway monta ese archivo y sigue viendo la versión anterior hasta recrearlo
docker compose up -d --force-recreate gateway
```

## Reglas para Claude

- Solo el gateway publica un puerto (80). Los microservicios no publican el suyo (3001 y 3002 solo dentro de Docker).
- No agregues contenedores de Redis ni PostgreSQL a este compose.
- No crees ni sobrescribas el `.env` con valores inventados: pide los valores al usuario.
- Si cambias variables, actualiza `.env.example`.
- Antes de `docker compose down -v`, `docker system prune` o borrar imágenes: pedir confirmación.
- `DETALLE_FACTURAS_URL` no va en `.env`: está fija en el compose y en `sin-docker/facturas-service.service`.

## Comandos útiles (dentro de la VM 1)

```bash
cd ~/lab/backend
docker compose ps
docker compose logs -f facturas-service          # incluye una línea [DetalleCliente] por cada llamada al detalle
docker compose logs -f detalle-facturas-service
curl http://localhost/api/gateway/salud
curl http://localhost/api/facturas/salud
curl http://localhost/api/detalle-facturas/salud
nc -zv 192.168.56.11 6379     # ¿llego a Redis?
nc -zv 192.168.56.12 5432     # ¿llego a PostgreSQL?
```
