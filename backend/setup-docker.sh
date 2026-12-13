#!/usr/bin/env bash
# Prepara la VM 1 (vm-backend, 192.168.56.10): instala Docker y abre el firewall.
# Uso (dentro de la VM 1):  sudo bash setup-docker.sh
# Detener el script ante cualquier error, variable sin definir o fallo en una tubería.
set -euo pipefail

RED_HOSTONLY="192.168.56.0/24"
# Usuario real que ejecutó sudo (el que usará docker sin sudo).
USUARIO="${SUDO_USER:-$USER}"

# Debe ejecutarse como root (con sudo).
if [[ $EUID -ne 0 ]]; then echo "Ejecuta con sudo"; exit 1; fi

# Herramientas de diagnóstico: nc (probar puertos), psql y redis-cli (probar las otras VMs).
apt-get update
apt-get install -y ca-certificates curl netcat-openbsd postgresql-client redis-tools || true

# Docker Engine + plugin compose (script oficial).
curl -fsSL https://get.docker.com | sh
# Añade el usuario al grupo docker (tiene efecto al volver a iniciar sesión).
usermod -aG docker "$USUARIO"
# Arranca Docker ahora y en cada encendido de la VM.
systemctl enable --now docker

# Firewall: SSH y HTTP (gateway) desde la red Host-Only.
# Nota: Docker publica puertos por iptables y puede saltarse ufw; en esta red aislada es aceptable.
ufw allow from "$RED_HOSTONLY" to any port 22 proto tcp
ufw allow from "$RED_HOSTONLY" to any port 80 proto tcp
ufw --force enable
ufw status verbose

# Carpeta del laboratorio, propiedad del usuario.
mkdir -p "/home/${USUARIO}/lab"
chown -R "${USUARIO}:${USUARIO}" "/home/${USUARIO}/lab"

echo
echo "Listo. Cierra la sesión SSH y vuelve a entrar para usar docker sin sudo."
echo "Prueba de conectividad hacia las otras VMs:"
echo "  nc -zv 192.168.56.11 6379   # Redis"
echo "  nc -zv 192.168.56.12 5432   # PostgreSQL"
