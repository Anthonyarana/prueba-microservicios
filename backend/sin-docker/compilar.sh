#!/usr/bin/env bash
# Compila los 2 microservicios en la VM 1 para el MODO SIN DOCKER (rama vm1-sin-docker).
# Es lo que en Docker hace la etapa "compilacion" del Dockerfile: npm ci + npm run build → dist/.
# Se ejecuta SIN sudo (con tu usuario), después de instalar.sh y después de cada "git pull":
#   cd ~/lab/backend && bash sin-docker/compilar.sh
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
  echo "Ejecútalo sin sudo: node_modules/ y dist/ deben ser de tu usuario, no de root." >&2
  exit 1
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$(dirname "$DIR")"

for s in facturas-service detalle-facturas-service; do
  echo "== $s"
  cd "$BACKEND/$s"
  # npm ci: instala exactamente las versiones de package-lock.json (también las de desarrollo, para compilar).
  npm ci --no-audit --no-fund
  # nest build: TypeScript → JavaScript en dist/ (dist/main.js es lo que arranca systemd).
  npm run build
done

echo
echo "Compilado. Si el modo nativo está activo, reinicia los servicios para usar el código nuevo:"
echo "  sudo systemctl restart facturas-service detalle-facturas-service"
