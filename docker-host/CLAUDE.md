# docker-host: Docker Desktop en el host (tu PC)

Levanta **Redis** y **PostgreSQL con Northwind** en contenedores de Docker Desktop, para programar y probar
`backend/facturas-service`, `backend/detalle-facturas-service` y el `frontend/` **sin encender las VMs**. Simula la VM 2 y la VM 3.

| Contenedor | Simula | Puerto en el host | Datos |
|---|---|---|---|
| `postgres` (postgres:17) | VM 3 | `127.0.0.1:5433` (el 5432 lo usa un PostgreSQL local de Windows) | Base `northwind` + usuario `nw_lector` (solo lectura) |
| `redis` (redis:7-alpine) | VM 2 | `127.0.0.1:6379` | Caché con contraseña |

Esta carpeta es solo para el host: **no se usa en las VMs**.

## Primera vez (PowerShell, dentro de `docker-host/`)

```powershell
cd docker-host
Invoke-WebRequest https://raw.githubusercontent.com/pthom/northwind_psql/master/northwind.sql -OutFile init/01-northwind.sql
copy .env.example .env        # el usuario completa las contraseñas
docker compose up -d
docker compose logs -f postgres   # esperar "database system is ready to accept connections"
```

Si el usuario ya tiene un `northwind.sql` propio, se copia como `init/01-northwind.sql` en lugar de descargarlo
(debe crear las tablas `orders`, `order_details`, `customers` y `products` con los nombres en minúscula).

Comprobar:

```powershell
docker compose exec postgres psql -U nw_lector -d northwind -c "SELECT count(*) FROM orders;"          # 830
docker compose exec postgres psql -U nw_lector -d northwind -c "SELECT count(*) FROM order_details;"   # 2155
docker compose exec redis redis-cli -a <clave> ping                                                     # PONG
```

## Reglas para Claude

- Los scripts de `init/` solo corren cuando el volumen está vacío. Recargar Northwind = `docker compose down -v`:
  **pedir confirmación antes**.
- `init/02-usuario-lector.sh` debe conservar fines de línea **LF** (lo asegura `.gitattributes`).
- Puertos publicados solo en `127.0.0.1`.
- `init/01-northwind.sql` y `.env` no se suben a GitHub (están en `.gitignore`).
- Si VirtualBox y Docker Desktop van lentos a la vez, apagar las VMs durante esta fase.
