#!/usr/bin/env bash
# Instala y configura Redis en la VM 2 (vm-redis, 192.168.56.11).
# Uso (dentro de la VM 2):  sudo bash setup-redis.sh
# Pide la contraseña de Redis; usa solo letras y números (va dentro de una URL).
set -euo pipefail

IP_PROPIA="192.168.56.11"
IP_BACKEND="192.168.56.10"
RED_HOSTONLY="192.168.56.0/24"

if [[ $EUID -ne 0 ]]; then echo "Ejecuta con sudo"; exit 1; fi

# Si REDIS_PASS viene como variable de entorno no se pregunta (útil para ejecución no interactiva).
if [[ -z "${REDIS_PASS:-}" ]]; then
  read -r -s -p "Contraseña para Redis (solo letras y números): " REDIS_PASS; echo
fi
if [[ ! "$REDIS_PASS" =~ ^[A-Za-z0-9]{12,}$ ]]; then
  echo "La contraseña debe tener al menos 12 caracteres, solo letras y números."; exit 1
fi

apt-get update
# Ubuntu puede ofrecer Redis o Valkey (fork compatible). Se intenta Redis primero.
if apt-get install -y redis-server; then
  CONF="/etc/redis/redis.conf"; SERVICIO="redis-server"; CLI="redis-cli"
else
  apt-get install -y valkey-server
  CONF="/etc/valkey/valkey.conf"; SERVICIO="valkey-server"; CLI="valkey-cli"
fi

cp -n "$CONF" "$CONF.original"

# Quitar un bloque previo de este script (si se ejecuta dos veces) y agregar la configuración.
sed -i '/# >>> laboratorio >>>/,/# <<< laboratorio <<</d' "$CONF"
cat >> "$CONF" <<EOF
# >>> laboratorio >>>
# En Redis la última aparición de una directiva es la que vale.
bind 127.0.0.1 ${IP_PROPIA}
protected-mode yes
port 6379
requirepass ${REDIS_PASS}
maxmemory 256mb
maxmemory-policy allkeys-lru
appendonly yes
# <<< laboratorio <<<
EOF
chmod 640 "$CONF"

systemctl enable "$SERVICIO"
systemctl restart "$SERVICIO"

# Firewall: SSH desde la red Host-Only y Redis solo desde la VM 1.
ufw allow from "$RED_HOSTONLY" to any port 22 proto tcp
ufw allow from "$IP_BACKEND" to any port 6379 proto tcp
ufw --force enable
ufw status verbose

echo
echo "Prueba local:"
REDISCLI_AUTH="$REDIS_PASS" "$CLI" -h 127.0.0.1 ping
echo
echo "Listo. En la VM 1 usa:  REDIS_URL=redis://:<tu-contraseña>@${IP_PROPIA}:6379"
