# VM 3: PostgreSQL con Northwind (192.168.56.12)

Infraestructura de la base de datos. **Aquí no hay código de aplicación.**

## Qué hay en la VM

- Ubuntu Server sin interfaz gráfica, PostgreSQL instalado con `setup-postgres.sh`.
- Base `northwind` cargada desde https://github.com/pthom/northwind_psql (830 `orders`, 2155 `order_details`).
- Usuario `nw_lector`: **solo `SELECT`** sobre `northwind`. Es el que usan los dos microservicios (`facturas-service` y `detalle-facturas-service`).
- Escucha en `localhost` y `192.168.56.12:5432`.
- `pg_hba.conf`: `nw_lector` solo entra a `northwind` y solo desde la VM 1 (`192.168.56.10`), con `scram-sha-256`.
- Firewall (ufw): 5432 solo para la VM 1; SSH desde la red Host-Only.

## Cómo se conectan los microservicios (los dos, con la misma URL)

```
DATABASE_URL=postgresql://nw_lector:<clave>@192.168.56.12:5432/northwind
```

## Cómo llega a la VM 3 (por GitHub)

```bash
git clone <url-del-repositorio> ~/lab
cd ~/lab/postgres
sudo cp netplan-60-hostonly.yaml /etc/netplan/60-hostonly.yaml   # IP fija 192.168.56.12 (revisar el nombre del adaptador con: ip -br a)
sudo chmod 600 /etc/netplan/60-hostonly.yaml && sudo netplan apply
sudo bash setup-postgres.sh                                               # pide la contraseña
```

De todo el repositorio, esta VM solo usa la carpeta `postgres/`.

## Reglas para Claude

- No modificar el esquema ni los datos de Northwind. Nada de `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`.
- No ampliar los permisos de `nw_lector`.
- Para administrar se entra por SSH (o por el MCP de SSH) y se usa `sudo -u postgres psql`;
  cualquier cambio de configuración (`postgresql.conf`, `pg_hba.conf`, ufw) se propone y se confirma antes.
- Volver a ejecutar `setup-postgres.sh` es seguro: no recarga Northwind si ya existe.

## Comandos útiles para la demostración (dentro de la VM 3)

```bash
sudo -u postgres psql -d northwind -c "SELECT count(*) FROM orders;"
# Ver en vivo los SELECT que llegan desde la VM 1 (activar solo durante la demo):
sudo -u postgres psql -c "ALTER SYSTEM SET log_statement = 'all';" -c "SELECT pg_reload_conf();"
sudo tail -f /var/log/postgresql/postgresql-*-main.log
# Desactivar al terminar:
sudo -u postgres psql -c "ALTER SYSTEM RESET log_statement;" -c "SELECT pg_reload_conf();"
```
