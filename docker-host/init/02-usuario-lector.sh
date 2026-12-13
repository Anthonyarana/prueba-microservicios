#!/usr/bin/env bash
# Se ejecuta automáticamente la primera vez que arranca el contenedor de PostgreSQL de desarrollo,
# después de 01-northwind.sql. Crea el usuario de solo lectura que usan los dos microservicios.
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v lector_pass="$NW_LECTOR_PASSWORD" <<'SQL'
CREATE ROLE nw_lector LOGIN PASSWORD :'lector_pass';
GRANT CONNECT ON DATABASE northwind TO nw_lector;
GRANT USAGE ON SCHEMA public TO nw_lector;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO nw_lector;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO nw_lector;
SQL

echo "Usuario nw_lector creado (solo lectura)."
