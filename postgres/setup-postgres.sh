#!/usr/bin/env bash
# Instala PostgreSQL en la VM 3 (vm-postgres, 192.168.56.12), carga la base Northwind y crea el usuario
# de solo lectura nw_lector que usan los dos microservicios (facturas-service y detalle-facturas-service).
# Uso (dentro de la VM 3):  sudo bash setup-postgres.sh
# Contraseña: solo letras y números, mínimo 12 caracteres (va dentro de una URL).
# Detener el script ante cualquier error, variable sin definir o fallo en una tubería.
set -euo pipefail

# IPs de la red Host-Only y origen del script SQL de Northwind.
IP_PROPIA="192.168.56.12"
IP_BACKEND="192.168.56.10"
RED_HOSTONLY="192.168.56.0/24"
URL_NORTHWIND="https://raw.githubusercontent.com/pthom/northwind_psql/master/northwind.sql"

# Debe ejecutarse como root (con sudo).
if [[ $EUID -ne 0 ]]; then echo "Ejecuta con sudo"; exit 1; fi

# Si LECTOR_PASS viene como variable de entorno no se pregunta (útil para ejecución no interactiva).
if [[ -z "${LECTOR_PASS:-}" ]]; then
  read -r -s -p "Contraseña para nw_lector (solo letras y números, 12+): " LECTOR_PASS; echo
fi
# Validación: 12+ caracteres, solo letras y números (así no rompe la URL postgresql://...).
if [[ ! "$LECTOR_PASS" =~ ^[A-Za-z0-9]{12,}$ ]]; then
  echo "Debe tener al menos 12 caracteres, solo letras y números."; exit 1
fi

# Instala PostgreSQL (la versión que traiga Ubuntu) y curl para descargar Northwind.
apt-get update
apt-get install -y postgresql curl

# Detecta la versión instalada (p. ej. 18) para encontrar su carpeta de configuración.
PGVER="$(ls /etc/postgresql | sort -V | tail -1)"
PGDIR="/etc/postgresql/${PGVER}/main"
echo "PostgreSQL versión ${PGVER} en ${PGDIR}"

# 1) Escuchar también en la IP de la red Host-Only.
sed -i "s/^#\?listen_addresses\s*=.*/listen_addresses = 'localhost,${IP_PROPIA}'/" "${PGDIR}/postgresql.conf"

# 1b) Arrancar PostgreSQL solo cuando ya existe la IP ${IP_PROPIA}. Si arranca antes, no puede escuchar en
# ella y se queda SOLO en 127.0.0.1 para siempre (la VM 1 recibe "Connection refused"). Esperar a
# network-online.target no basta: si la VM va lenta, las tarjetas de red aparecen después de esa señal.
# Por eso, antes de arrancar (ExecStartPre), espera hasta 180 s a que la IP exista; el "-" hace que, si no
# aparece, arranque igual en local. Se aplica a la plantilla postgresql@.service (cualquier versión).
mkdir -p /etc/systemd/system/postgresql@.service.d
cat > /etc/systemd/system/postgresql@.service.d/10-esperar-red.conf <<UNIDAD
# Laboratorio: PostgreSQL arranca cuando ya existe la IP de la red Host-Only (${IP_PROPIA}).
[Unit]
Wants=network-online.target
After=network-online.target

[Service]
ExecStartPre=-/usr/bin/timeout 180 /bin/sh -c "until ip -4 -o addr show | grep -qF ' ${IP_PROPIA}/'; do sleep 2; done"
UNIDAD
systemctl daemon-reload

# 2) nw_lector solo puede entrar a northwind y solo desde la VM 1.
# Se borra el bloque de una ejecución anterior y se añade la regla: conexión TCP (host) a la base
# northwind, usuario nw_lector, solo desde la IP de la VM 1 (/32), con contraseña cifrada (scram-sha-256).
sed -i '/# >>> laboratorio >>>/,/# <<< laboratorio <<</d' "${PGDIR}/pg_hba.conf"
cat >> "${PGDIR}/pg_hba.conf" <<EOF
# >>> laboratorio >>>
host    northwind    nw_lector    ${IP_BACKEND}/32    scram-sha-256
# <<< laboratorio <<<
EOF
# Reinicio para aplicar listen_addresses y pg_hba.conf.
systemctl restart postgresql

# 3) Base northwind (solo se carga si todavía no tiene la tabla orders).
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='northwind'" | grep -q 1; then
  sudo -u postgres createdb northwind
fi
if ! sudo -u postgres psql -d northwind -tAc "SELECT to_regclass('public.orders')" | grep -q orders; then
  echo "Descargando y cargando Northwind..."
  curl -fsSL "$URL_NORTHWIND" -o /tmp/northwind.sql
  sudo -u postgres psql -q -v ON_ERROR_STOP=1 -d northwind -f /tmp/northwind.sql >/dev/null
  rm -f /tmp/northwind.sql
else
  echo "Northwind ya estaba cargada; no se toca."
fi

# 4) Usuario de solo lectura.
# SQL que se ejecuta como administrador (postgres):
#   - crea el rol nw_lector si no existe y le pone la contraseña (pasada como variable, no escrita en el SQL)
#   - quita a PUBLIC el permiso de conectarse a northwind y se lo da solo a nw_lector
#   - le da SELECT (solo lectura) sobre todas las tablas actuales y futuras del esquema public
sudo -u postgres psql -v ON_ERROR_STOP=1 -d northwind -v lector_pass="$LECTOR_PASS" <<'SQL'
SELECT 'CREATE ROLE nw_lector LOGIN'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nw_lector') \gexec
ALTER ROLE nw_lector WITH PASSWORD :'lector_pass';
REVOKE CONNECT ON DATABASE northwind FROM PUBLIC;
GRANT CONNECT ON DATABASE northwind TO nw_lector;
GRANT USAGE ON SCHEMA public TO nw_lector;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO nw_lector;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO nw_lector;
SQL

# 5) Firewall: SSH desde la red Host-Only y PostgreSQL solo desde la VM 1.
ufw allow from "$RED_HOSTONLY" to any port 22 proto tcp
ufw allow from "$IP_BACKEND" to any port 5432 proto tcp
ufw --force enable
ufw status verbose

# Comprobación final: deben salir 830 facturas y 2155 líneas.
echo
sudo -u postgres psql -d northwind -c "SELECT (SELECT count(*) FROM orders) AS facturas, (SELECT count(*) FROM order_details) AS lineas;"
echo "Listo. En la VM 1 usa:"
echo "  DATABASE_URL=postgresql://nw_lector:<clave>@${IP_PROPIA}:5432/northwind"
