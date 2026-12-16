#!/usr/bin/env bash
# Cambia la VM 1 entre los dos modos (rama vm1-sin-docker). Los dos usan el puerto 80: nunca a la vez.
#   sudo bash sin-docker/cambiar-modo.sh nativo   → para los contenedores; arranca Nginx y los 2 node con systemd
#   sudo bash sin-docker/cambiar-modo.sh docker   → para Nginx y los 2 node; levanta los contenedores
#   sudo bash sin-docker/cambiar-modo.sh estado   → muestra qué está corriendo y quién escucha en 80, 3001 y 3002
# El modo elegido se mantiene al reiniciar la VM (enable/disable en systemd; restart: unless-stopped en Docker).
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Ejecuta con sudo: sudo bash $0 nativo|docker|estado" >&2
  exit 1
fi

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$(dirname "$DIR")"
SERVICIOS=(facturas-service detalle-facturas-service)

# Espera a que el gateway responda en el puerto 80 y muestra el /salud de cada microservicio.
comprobar() {
  echo "== Comprobación (curl a través del gateway del puerto 80)"
  for ruta in gateway/salud facturas/salud detalle-facturas/salud; do
    for _ in $(seq 1 20); do
      if respuesta="$(curl -sf "http://localhost/api/$ruta")"; then break; fi
      respuesta=""
      sleep 1
    done
    echo "/api/$ruta → ${respuesta:-NO RESPONDE (revisa: journalctl -u <servicio> -n 50)}"
  done
}

estado() {
  echo "== systemd (modo nativo)"
  for s in nginx "${SERVICIOS[@]}"; do
    printf '%-26s %-9s arranque automático: %s\n' "$s" \
      "$(systemctl is-active "$s" 2>/dev/null || true)" "$(systemctl is-enabled "$s" 2>/dev/null || true)"
  done
  echo "== Docker (modo contenedores)"
  (cd "$BACKEND" && docker compose ps -a --format '{{.Service}}: {{.Status}}') || true
  echo "== Quién escucha en los puertos 80, 3001 y 3002"
  ss -tlnp | grep -E ':(80|3001|3002)\b' || echo "(nadie)"
}

case "${1:-estado}" in
  nativo)
    # Antes de tocar nada: comprobar que instalar.sh y compilar.sh ya se ejecutaron.
    if ! command -v nginx >/dev/null 2>&1 || [ ! -f /etc/systemd/system/facturas-service.service ]; then
      echo "Falta la instalación: sudo bash $DIR/instalar.sh" >&2
      exit 1
    fi
    for s in "${SERVICIOS[@]}"; do
      if [ ! -f "$BACKEND/$s/dist/main.js" ]; then
        echo "Falta compilar $s: bash $DIR/compilar.sh (sin sudo)" >&2
        exit 1
      fi
    done
    # Siempre la versión del repositorio, por si cambió con git pull. Si tiene errores, se para aquí
    # y los contenedores siguen funcionando.
    install -m 644 "$DIR/nginx-sin-docker.conf" /etc/nginx/sites-available/lab-microservicios
    nginx -t
    echo "== Parando los contenedores (no se borra nada: docker compose stop)"
    (cd "$BACKEND" && docker compose stop)
    echo "== Arrancando los 2 microservicios con Node y Nginx (y activando su arranque automático)"
    systemctl enable --now "${SERVICIOS[@]}" nginx
    comprobar
    ;;
  docker)
    echo "== Parando Nginx y los 2 node (y quitando su arranque automático)"
    systemctl disable --now nginx "${SERVICIOS[@]}" || true
    echo "== Levantando los contenedores"
    (cd "$BACKEND" && docker compose up -d)
    comprobar
    ;;
  estado)
    estado
    ;;
  *)
    echo "Uso: sudo bash $0 nativo|docker|estado" >&2
    exit 1
    ;;
esac
