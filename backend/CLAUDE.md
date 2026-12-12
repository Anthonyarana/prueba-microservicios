# backend: VM 1 (192.168.56.10)

Todo lo que corre en la VM 1: **Docker Compose** con el gateway Nginx y `facturas-service`.
Redis (VM 2) y PostgreSQL (VM 3) **no** se declaran aquí: están en otras máquinas.

## Archivos

| Archivo | Qué hace |
|---|---|
| `facturas-service/` | Código del microservicio NestJS (ver su `CLAUDE.md`) |
| `docker-compose.yml` | Gateway + `facturas-service` (construye desde `./facturas-service`) |
| `nginx.conf` | Ruta `/api/facturas` y salud del gateway |
| `.env.example` | Plantilla; en la VM se copia a `.env` (nunca se sube a GitHub) |
| `setup-docker.sh` | Instala Docker en la VM 1 y abre el firewall (22 y 80 desde la red Host-Only) |
| `netplan-60-hostonly.yaml` | IP fija 192.168.56.10 |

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
```

## Reglas para Claude

- Solo el gateway publica un puerto (80). `facturas-service` no publica el suyo.
- No agregues contenedores de Redis ni PostgreSQL a este compose.
- No crees ni sobrescribas el `.env` con valores inventados: pide los valores al usuario.
- Si cambias variables, actualiza `.env.example`.
- Antes de `docker compose down -v`, `docker system prune` o borrar imágenes: pedir confirmación.

## Comandos útiles (dentro de la VM 1)

```bash
cd ~/lab/backend
docker compose ps
docker compose logs -f facturas-service
curl http://localhost/api/gateway/salud
curl http://localhost/api/facturas/salud
nc -zv 192.168.56.11 6379     # ¿llego a Redis?
nc -zv 192.168.56.12 5432     # ¿llego a PostgreSQL?
```
