#!/usr/bin/env bash
# Prepara la VM 1 para correr los 2 microservicios SIN Docker (rama vm1-sin-docker). Se ejecuta UNA vez:
#   cd ~/lab/backend && sudo bash sin-docker/instalar.sh
# Instala Node.js y Nginx, crea los servicios systemd y compila los microservicios.
# NO cambia de modo: al terminar, la VM sigue en modo Docker. Para pasar a nativo: sudo bash sin-docker/cambiar-modo.sh nativo
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Ejecuta con sudo: sudo bash $0" >&2
  exit 1
fi
# Usuario normal que llamó a sudo: los servicios correrán con él, nunca como root.
USUARIO="${SUDO_USER:-}"
if [ -z "$USUARIO" ] || [ "$USUARIO" = "root" ]; then
  echo "Ejecuta el script con sudo desde tu usuario normal (no como root directamente)." >&2
  exit 1
fi

# Rutas a partir de la ubicación del script: backend/sin-docker/ → backend/
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$(dirname "$DIR")"
SERVICIOS=(facturas-service detalle-facturas-service)

if [ ! -f "$BACKEND/.env" ]; then
  echo "Falta $BACKEND/.env: es el mismo archivo que usa Docker (copia .env.example y pon las claves)." >&2
  exit 1
fi

echo "== 1/4 Node.js"
# Se usa la MISMA versión mayor de Node que la imagen Docker ya construida, para comparar en igualdad.
# Si la imagen no existe, se usa 24. También se puede forzar: sudo NODE_MAJOR=24 bash sin-docker/instalar.sh
NODE_MAJOR="${NODE_MAJOR:-}"
if [ -z "$NODE_MAJOR" ] && command -v docker >/dev/null 2>&1 \
   && docker image inspect backend-facturas-service >/dev/null 2>&1; then
  NODE_MAJOR="$(docker run --rm --entrypoint node backend-facturas-service -p 'process.versions.node.split(".")[0]')"
  echo "La imagen Docker usa Node $NODE_MAJOR: se instala la misma versión mayor."
fi
NODE_MAJOR="${NODE_MAJOR:-24}"

if command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" = "$NODE_MAJOR" ]; then
  echo "Node $(node -v) ya está instalado."
else
  # Repositorio oficial de NodeSource (el de Ubuntu trae una versión más antigua).
  apt-get update
  apt-get install -y ca-certificates curl gnupg
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  # Prioridad para que apt elija el nodejs de NodeSource y no el de Ubuntu.
  printf 'Package: nodejs\nPin: origin deb.nodesource.com\nPin-Priority: 600\n' > /etc/apt/preferences.d/nodesource
  apt-get update
  apt-get install -y nodejs
fi
NODE="$(command -v node)"
echo "Node: $("$NODE" -v) en $NODE · npm: $(npm -v)"

echo "== 2/4 Nginx"
if ! command -v nginx >/dev/null 2>&1; then
  # Al instalarse, Nginx intenta arrancar en el puerto 80, que está ocupado por el gateway de Docker
  # y la instalación fallaría. Se para el gateway un momento y se vuelve a levantar al final.
  GATEWAY_PARADO=no
  if command -v docker >/dev/null 2>&1 && [ -n "$(cd "$BACKEND" && docker compose ps -q gateway 2>/dev/null)" ]; then
    (cd "$BACKEND" && docker compose stop gateway)
    GATEWAY_PARADO=si
  fi
  apt-get install -y nginx
  # Queda instalado pero apagado y sin arranque automático: lo enciende cambiar-modo.sh nativo.
  systemctl disable --now nginx
  if [ "$GATEWAY_PARADO" = si ]; then
    (cd "$BACKEND" && docker compose start gateway)
  fi
else
  echo "Nginx ya está instalado."
fi
# Se desactiva el sitio de ejemplo de Nginx (solo se quita el enlace; el archivo sigue en sites-available).
rm -f /etc/nginx/sites-enabled/default
install -m 644 "$DIR/nginx-sin-docker.conf" /etc/nginx/sites-available/lab-microservicios
ln -sf /etc/nginx/sites-available/lab-microservicios /etc/nginx/sites-enabled/lab-microservicios
nginx -t

echo "== 3/4 Servicios systemd"
for s in "${SERVICIOS[@]}"; do
  # La plantilla tiene @USUARIO@, @BACKEND@ y @NODE@: se reemplazan por los valores de esta VM.
  sed -e "s|@USUARIO@|$USUARIO|g" -e "s|@BACKEND@|$BACKEND|g" -e "s|@NODE@|$NODE|g" \
    "$DIR/$s.service" > "/etc/systemd/system/$s.service"
  echo "Creado /etc/systemd/system/$s.service"
done
systemctl daemon-reload

echo "== 4/4 Compilar los microservicios (como $USUARIO, no como root)"
sudo -u "$USUARIO" -H bash "$DIR/compilar.sh"

echo
echo "Listo. La VM 1 sigue en modo Docker. Para pasar a Node.js sin Docker:"
echo "  sudo bash $DIR/cambiar-modo.sh nativo"
